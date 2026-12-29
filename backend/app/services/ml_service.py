"""Runtime ML inference & interpretability service for ABYSS."""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.core.config import ML_ARTIFACTS_DIR
from app.models.schema import EnvironmentalReading
from app.services.simulation_engine import classify_do_risk

FEATURE_LABELS = {
    "dissolved_oxygen": "Current Dissolved Oxygen",
    "temperature_c": "Water Temperature",
    "salinity_psu": "Salinity",
    "ph": "pH Level",
    "chlorophyll_ug_l": "Chlorophyll-a (Algae)",
    "turbidity_ntu": "Turbidity",
    "depth_m": "Water Depth",
    "current_speed_ms": "Ocean Current Speed",
    "wind_speed_ms": "Wind Speed",
    "hour_sin": "Diurnal Cycle (Sin)",
    "hour_cos": "Diurnal Cycle (Cos)",
    "doy_sin": "Seasonal Cycle (Sin)",
    "doy_cos": "Seasonal Cycle (Cos)",
    "do_lag_1h": "DO 1h Ago",
    "do_lag_3h": "DO 3h Ago",
    "do_lag_6h": "DO 6h Ago",
    "do_lag_12h": "DO 12h Ago",
    "do_roll_mean_6h": "6h Mean DO",
    "do_roll_std_6h": "6h DO Volatility",
    "do_roll_mean_24h": "24h Mean DO",
    "chl_roll_mean_12h": "12h Mean Chlorophyll-a",
    "temp_roll_mean_12h": "12h Mean Temperature",
    "do_trend_3h": "3h Oxygen Trend",
}


class MLService:
    def __init__(self) -> None:
        self._loaded = False
        self._metadata: dict[str, Any] | None = None
        self._regressors: dict[int, Any] = {}
        self._classifiers: dict[int, Any] = {}

    def load(self) -> bool:
        if self._loaded:
            return bool(self._regressors)
        meta_path: Path = ML_ARTIFACTS_DIR / "model_metadata.json"
        if not meta_path.exists():
            self._loaded = True
            return False
        self._metadata = json.loads(meta_path.read_text(encoding="utf-8"))
        for horizon in (6, 12, 24):
            reg_path = ML_ARTIFACTS_DIR / f"xgb_do_{horizon}h.joblib"
            clf_path = ML_ARTIFACTS_DIR / f"xgb_hypoxia_clf_{horizon}h.joblib"
            if reg_path.exists():
                self._regressors[horizon] = joblib.load(reg_path)
            if clf_path.exists():
                self._classifiers[horizon] = joblib.load(clf_path)
        self._loaded = True
        return bool(self._regressors)

    @property
    def metadata(self) -> dict[str, Any] | None:
        self.load()
        return self._metadata

    def build_feature_vector(self, readings: list[EnvironmentalReading], depth_m: float) -> tuple[np.ndarray, dict[str, float]]:
        """Build leak-free feature vector strictly from past-to-present readings ordered oldest->newest."""
        latest = readings[-1]
        ts = latest.recorded_at or datetime.now(timezone.utc)
        hour = ts.hour + ts.minute / 60.0
        doy = ts.timetuple().tm_yday

        do_series = [r.dissolved_oxygen if r.dissolved_oxygen is not None else 5.5 for r in readings]
        chl_series = [r.chlorophyll_ug_l if r.chlorophyll_ug_l is not None else 4.0 for r in readings]
        temp_series = [r.temperature_c if r.temperature_c is not None else 29.0 for r in readings]

        def _lag(arr: list[float], k: int) -> float:
            idx = max(0, len(arr) - 1 - k)
            return float(arr[idx])

        do_curr = do_series[-1]
        do_lag_3 = _lag(do_series, 3)

        feat_map = {
            "dissolved_oxygen": float(do_curr),
            "temperature_c": float(latest.temperature_c if latest.temperature_c is not None else 29.0),
            "salinity_psu": float(latest.salinity_psu if latest.salinity_psu is not None else 34.4),
            "ph": float(latest.ph if latest.ph is not None else 8.05),
            "chlorophyll_ug_l": float(latest.chlorophyll_ug_l if latest.chlorophyll_ug_l is not None else 4.0),
            "turbidity_ntu": float(latest.turbidity_ntu if latest.turbidity_ntu is not None else 3.2),
            "depth_m": float(depth_m),
            "current_speed_ms": float(latest.current_speed_ms if latest.current_speed_ms is not None else 0.35),
            "wind_speed_ms": float(latest.wind_speed_ms if latest.wind_speed_ms is not None else 4.5),
            "hour_sin": math.sin(2.0 * math.pi * hour / 24.0),
            "hour_cos": math.cos(2.0 * math.pi * hour / 24.0),
            "doy_sin": math.sin(2.0 * math.pi * doy / 365.0),
            "doy_cos": math.cos(2.0 * math.pi * doy / 365.0),
            "do_lag_1h": _lag(do_series, 1),
            "do_lag_3h": do_lag_3,
            "do_lag_6h": _lag(do_series, 6),
            "do_lag_12h": _lag(do_series, 12),
            "do_roll_mean_6h": float(np.mean(do_series[-6:])),
            "do_roll_std_6h": float(np.std(do_series[-6:])),
            "do_roll_mean_24h": float(np.mean(do_series[-24:])),
            "chl_roll_mean_12h": float(np.mean(chl_series[-12:])),
            "temp_roll_mean_12h": float(np.mean(temp_series[-12:])),
            "do_trend_3h": float(do_curr - do_lag_3),
        }

        order = self._metadata["features"] if self._metadata else list(feat_map.keys())
        vec = np.array([[feat_map[k] for k in order]], dtype=float)
        return vec, feat_map

    def explain_factors(self, feat_map: dict[str, float], horizon: int = 12) -> list[dict[str, Any]]:
        """Explain key correlated drivers pushing DO up or down (clearly non-causal correlation note)."""
        meta_h = (self._metadata or {}).get("horizons", {}).get(str(horizon), {})
        importances: dict[str, float] = meta_h.get("feature_importance", {})

        # Physically anchored reference baseline for directional signal
        baselines = {
            "chlorophyll_ug_l": 5.0,
            "chl_roll_mean_12h": 5.0,
            "temperature_c": 28.8,
            "temp_roll_mean_12h": 28.8,
            "current_speed_ms": 0.35,
            "wind_speed_ms": 4.5,
            "do_trend_3h": 0.0,
            "dissolved_oxygen": 5.8,
            "salinity_psu": 34.4,
            "turbidity_ntu": 3.5,
        }
        signs = {
            "chlorophyll_ug_l": -1.0,
            "chl_roll_mean_12h": -1.0,
            "temperature_c": -1.0,
            "temp_roll_mean_12h": -1.0,
            "current_speed_ms": 1.0,
            "wind_speed_ms": 1.0,
            "do_trend_3h": 1.0,
            "dissolved_oxygen": 1.0,
            "salinity_psu": -0.5,
            "turbidity_ntu": -0.7,
        }
        reasons = {
            "chlorophyll_ug_l": "Higher chlorophyll-a signals algal biomass whose respiration and decay consume oxygen.",
            "chl_roll_mean_12h": "Sustained algal bloom levels over 12h increase organic decomposition demand.",
            "temperature_c": "Warmer seawater holds less dissolved oxygen and accelerates microbial metabolism.",
            "temp_roll_mean_12h": "Persistent elevated water temperature promotes stratification and lower solubility.",
            "current_speed_ms": "Stronger currents flush coastal water and replenish dissolved oxygen from offshore.",
            "wind_speed_ms": "Higher wind speeds enhance atmospheric oxygen exchange across the sea surface.",
            "do_trend_3h": "Recent 3-hour trajectory strongly correlates with near-term oxygen inertia.",
            "dissolved_oxygen": "Current oxygen level anchors the starting point for multi-hour persistence.",
        }

        drivers = []
        for key, imp in list(importances.items())[:8]:
            val = feat_map.get(key, 0.0)
            base = baselines.get(key)
            if base is None:
                continue
            delta = val - base
            impact_dir = "UP" if (delta * signs.get(key, 1.0)) >= 0 else "DOWN"
            drivers.append(
                {
                    "feature": key,
                    "label": FEATURE_LABELS.get(key, key),
                    "value": round(val, 2),
                    "importance": round(float(imp), 4),
                    "direction": impact_dir,
                    "explanation": reasons.get(key, "Associated with oxygen variability in historical training patterns."),
                }
            )
        return drivers[:6]

    def predict_station(self, readings: list[EnvironmentalReading], depth_m: float) -> dict[str, Any]:
        self.load()
        if not readings:
            return {"error": "No readings available"}

        vec, feat_map = self.build_feature_vector(readings, depth_m)
        current_do = feat_map["dissolved_oxygen"]
        forecasts = []
        threshold_crossing_h: float | None = 0.0 if current_do < 2.0 else None

        prev_h = 0.0
        prev_do = current_do

        for horizon in (6, 12, 24):
            model = self._regressors.get(horizon)
            clf = self._classifiers.get(horizon)
            if model is not None:
                pred = float(np.clip(model.predict(vec)[0], 0.1, 10.0))
                resid = float(self._metadata["horizons"][str(horizon)]["residual_std"])
                prob = float(clf.predict_proba(vec)[0][1]) if clf is not None else (0.85 if pred < 3.0 else 0.15)
            else:
                # Honest physics-inspired fallback if model artifact hasn't been trained yet
                pred = float(np.clip(current_do + 0.5 * feat_map["do_trend_3h"] * (horizon / 6.0), 0.2, 9.0))
                resid = 0.45
                prob = float(np.clip((4.0 - pred) / 3.0, 0.02, 0.96))

            low = round(max(0.0, pred - 1.28 * resid), 2)
            high = round(min(12.0, pred + 1.28 * resid), 2)
            if threshold_crossing_h is None and pred < 2.0:
                frac = (prev_do - 2.0) / max(0.05, prev_do - pred)
                threshold_crossing_h = round(prev_h + max(0.0, min(1.0, frac)) * (horizon - prev_h), 1)
            prev_h = float(horizon)
            prev_do = pred

            forecasts.append(
                {
                    "horizon_hours": horizon,
                    "predicted_do": round(pred, 2),
                    "lower_bound_do": low,
                    "upper_bound_do": high,
                    "hypoxia_probability": round(prob, 3),
                    "risk_level": classify_do_risk(pred),
                }
            )

        min_pred = min(f["predicted_do"] for f in forecasts)
        return {
            "current_do": round(current_do, 2),
            "forecasts": forecasts,
            "predicted_min_do": round(min_pred, 2),
            "threshold_crossing_hours": threshold_crossing_h,
            "overall_risk": classify_do_risk(min_pred),
            "drivers": self.explain_factors(feat_map, horizon=12),
            "using_trained_model": bool(self._regressors),
            "correlation_notice": (
                "Feature attributions show statistical correlations learned from synthetic Gulf of Mannar "
                "training data and should not be interpreted as standalone proof of direct causation."
            ),
            "dataset_disclosure": (self._metadata or {}).get(
                "dataset_disclosure",
                "Synthetic demonstration model (train with ml/train_models.py).",
            ),
        }


ml_service = MLService()
