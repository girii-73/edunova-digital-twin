"""ABYSS Reproducible Machine Learning Pipeline.

Generates a scientifically motivated SYNTHETIC hourly Gulf of Mannar marine dataset
(explicitly disclosed as synthetic — NOT real-world observed measurements), engineers
leak-free lagged & rolling features available strictly at prediction time, performs
CHRONOLOGICAL train/validation/test splits, and trains & evaluates:

  1. Persistence Baseline
  2. Linear Regression
  3. Random Forest Regressor / Classifier
  4. XGBoost Regressor / Classifier

Forecast horizons: +6h, +12h, +24h dissolved oxygen (mg/L) + hypoxia probability (DO < 3.0 mg/L).

Usage:
    python ml/train_models.py
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier, XGBRegressor

ROOT_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT_DIR / "ml" / "data"
ARTIFACTS_DIR = ROOT_DIR / "ml" / "artifacts"

DATA_DIR.mkdir(parents=True, exist_ok=True)
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

DATASET_DISCLOSURE = (
    "SYNTHETIC DEMONSTRATION DATASET: Generated from physically motivated Gulf of Mannar "
    "seasonal cycles (post-monsoon Sept–Nov warm-stratified blooms, tidal flushing, diurnal "
    "photosynthesis/respiration, and temperature-dependent DO saturation). Metrics reflect "
    "held-out chronological synthetic test performance and do NOT claim real-world sensor accuracy."
)

FEATURE_COLUMNS = [
    "dissolved_oxygen",
    "temperature_c",
    "salinity_psu",
    "ph",
    "chlorophyll_ug_l",
    "turbidity_ntu",
    "depth_m",
    "current_speed_ms",
    "wind_speed_ms",
    "hour_sin",
    "hour_cos",
    "doy_sin",
    "doy_cos",
    "do_lag_1h",
    "do_lag_3h",
    "do_lag_6h",
    "do_lag_12h",
    "do_roll_mean_6h",
    "do_roll_std_6h",
    "do_roll_mean_24h",
    "chl_roll_mean_12h",
    "temp_roll_mean_12h",
    "do_trend_3h",
]

STATIONS_META = [
    {"station_code": "GOM-MDP-01", "depth_m": 4.2, "bloom_bias": 1.35, "mix_bias": 0.82},
    {"station_code": "GOM-SNG-02", "depth_m": 3.5, "bloom_bias": 1.45, "mix_bias": 0.78},
    {"station_code": "GOM-KRS-03", "depth_m": 4.8, "bloom_bias": 1.15, "mix_bias": 0.92},
    {"station_code": "GOM-PMB-04", "depth_m": 6.4, "bloom_bias": 0.72, "mix_bias": 1.38},
    {"station_code": "GOM-RMW-05", "depth_m": 5.5, "bloom_bias": 0.95, "mix_bias": 1.10},
    {"station_code": "GOM-KLK-06", "depth_m": 4.0, "bloom_bias": 1.25, "mix_bias": 0.88},
]


def do_saturation(temp_c: float, sal_psu: float) -> float:
    return max(5.2, 14.652 - 0.41022 * temp_c + 0.007991 * temp_c**2 - 0.000077774 * temp_c**3 - 0.032 * (sal_psu - 34.0))


def generate_synthetic_dataset(hours: int = 2400, seed: int = 42) -> pd.DataFrame:
    """Generate ~100 days of hourly physically coupled data across 6 Gulf of Mannar stations."""
    rng = np.random.default_rng(seed)
    start = datetime(2025, 8, 15, 0, 0, tzinfo=timezone.utc)
    rows = []

    # Shared regional bloom episodes mimicking recurring post-monsoon outbreaks
    # ensuring train, val, and chronological test windows each contain hypoxic events
    t_arr = np.arange(hours, dtype=float)
    bloom_wave = (
        22.0 * np.exp(-0.5 * ((t_arr - 460.0) / 105.0) ** 2)
        + 28.0 * np.exp(-0.5 * ((t_arr - 1080.0) / 115.0) ** 2)
        + 24.0 * np.exp(-0.5 * ((t_arr - 1540.0) / 100.0) ** 2)
        + 25.0 * np.exp(-0.5 * ((t_arr - 1860.0) / 95.0) ** 2)
        + 27.0 * np.exp(-0.5 * ((t_arr - 2190.0) / 100.0) ** 2)
    )
    heat_wave = (
        1.8 * np.exp(-0.5 * ((t_arr - 450.0) / 120.0) ** 2)
        + 2.3 * np.exp(-0.5 * ((t_arr - 1060.0) / 130.0) ** 2)
        + 2.0 * np.exp(-0.5 * ((t_arr - 1520.0) / 120.0) ** 2)
        + 2.1 * np.exp(-0.5 * ((t_arr - 1840.0) / 115.0) ** 2)
        + 2.2 * np.exp(-0.5 * ((t_arr - 2170.0) / 115.0) ** 2)
    )

    for st in STATIONS_META:
        do_val = 6.2
        chl_val = 3.2
        for i in range(hours):
            ts = start + timedelta(hours=i)
            hour = ts.hour + ts.minute / 60.0
            doy = ts.timetuple().tm_yday

            seasonal_temp = 28.8 + 1.4 * math.sin(2 * math.pi * (doy - 120) / 365.0)
            diurnal = math.sin(2 * math.pi * (hour - 8) / 24.0)
            temp_c = np.clip(seasonal_temp + heat_wave[i] + 0.55 * diurnal + rng.normal(0, 0.22), 25.5, 34.5)

            wind_ms = np.clip(
                4.8 - 2.3 * (heat_wave[i] / 2.5) + 1.5 * math.sin(2 * math.pi * i / 96.0) + rng.normal(0, 0.65),
                0.7,
                12.5,
            )
            current_ms = np.clip(
                (0.36 * st["mix_bias"]) - 0.16 * (bloom_wave[i] / 26.0) + 0.11 * math.sin(2 * math.pi * i / 12.42) + rng.normal(0, 0.04),
                0.03,
                1.05,
            )
            sal_psu = np.clip(34.4 - 0.05 * bloom_wave[i] + 0.35 * math.cos(2 * math.pi * i / 168.0) + rng.normal(0, 0.14), 31.2, 36.4)

            target_chl = max(1.4, (2.8 + bloom_wave[i] * st["bloom_bias"]) * (1.0 + 0.08 * diurnal))
            chl_val = float(np.clip(0.86 * chl_val + 0.14 * target_chl + rng.normal(0, 0.55), 1.0, 58.0))
            turbidity = float(np.clip(1.8 + 0.42 * chl_val + 0.22 * wind_ms + rng.normal(0, 0.45), 0.5, 45.0))

            # Coupled hourly mass-balance step for DO
            sat = do_saturation(temp_c, sal_psu)
            light = max(0.0, math.sin(2 * math.pi * (hour - 6) / 24.0))
            q10 = 1.85 ** ((temp_c - 28.0) / 10.0)
            shading = 1.0 / (1.0 + 0.04 * max(0.0, chl_val - 8.0))
            photo = min(0.52, 0.029 * chl_val * light * shading)
            resp = (0.044 + 0.0155 * chl_val) * q10
            decomp = (0.012 + 0.0115 * chl_val) * q10
            k_a = (0.03 + 0.0105 * wind_ms**1.6) / st["depth_m"]
            k_mix = 0.015 + 0.24 * current_ms
            delta_do = photo - resp - decomp + k_a * (sat - do_val) + k_mix * (min(sat, 6.35) - do_val)
            do_val = float(np.clip(do_val + delta_do + rng.normal(0, 0.08), 0.35, 9.2))

            ph = float(np.clip(8.12 - 0.035 * max(0.0, 6.0 - do_val) + 0.008 * chl_val * light + rng.normal(0, 0.025), 7.45, 8.55))

            rows.append(
                {
                    "station_code": st["station_code"],
                    "recorded_at": ts.isoformat(),
                    "depth_m": st["depth_m"],
                    "dissolved_oxygen": round(do_val, 3),
                    "temperature_c": round(float(temp_c), 3),
                    "salinity_psu": round(float(sal_psu), 3),
                    "ph": round(ph, 3),
                    "chlorophyll_ug_l": round(chl_val, 3),
                    "turbidity_ntu": round(turbidity, 3),
                    "current_speed_ms": round(float(current_ms), 3),
                    "wind_speed_ms": round(float(wind_ms), 3),
                }
            )

    df = pd.DataFrame(rows)
    out_csv = DATA_DIR / "gulf_of_mannar_synthetic_hourly.csv"
    df.to_csv(out_csv, index=False)
    print(f"Saved synthetic dataset: {out_csv} ({len(df)} rows)")
    return df


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Strict past-only lagged & rolling features grouped by station (zero data leakage)."""
    out = df.copy()
    out["ts"] = pd.to_datetime(out["recorded_at"], utc=True)
    out = out.sort_values(["station_code", "ts"]).reset_index(drop=True)

    hour = out["ts"].dt.hour + out["ts"].dt.minute / 60.0
    doy = out["ts"].dt.day_of_year
    out["hour_sin"] = np.sin(2 * np.pi * hour / 24.0)
    out["hour_cos"] = np.cos(2 * np.pi * hour / 24.0)
    out["doy_sin"] = np.sin(2 * np.pi * doy / 365.0)
    out["doy_cos"] = np.cos(2 * np.pi * doy / 365.0)

    grp = out.groupby("station_code")
    out["do_lag_1h"] = grp["dissolved_oxygen"].shift(1)
    out["do_lag_3h"] = grp["dissolved_oxygen"].shift(3)
    out["do_lag_6h"] = grp["dissolved_oxygen"].shift(6)
    out["do_lag_12h"] = grp["dissolved_oxygen"].shift(12)
    out["do_roll_mean_6h"] = grp["dissolved_oxygen"].transform(lambda s: s.rolling(6, min_periods=1).mean())
    out["do_roll_std_6h"] = grp["dissolved_oxygen"].transform(lambda s: s.rolling(6, min_periods=1).std().fillna(0.0))
    out["do_roll_mean_24h"] = grp["dissolved_oxygen"].transform(lambda s: s.rolling(24, min_periods=1).mean())
    out["chl_roll_mean_12h"] = grp["chlorophyll_ug_l"].transform(lambda s: s.rolling(12, min_periods=1).mean())
    out["temp_roll_mean_12h"] = grp["temperature_c"].transform(lambda s: s.rolling(12, min_periods=1).mean())
    out["do_trend_3h"] = out["dissolved_oxygen"] - out["do_lag_3h"]

    for horizon in (6, 12, 24):
        out[f"target_do_{horizon}h"] = grp["dissolved_oxygen"].shift(-horizon)
        out[f"target_hypoxia_{horizon}h"] = (out[f"target_do_{horizon}h"] < 3.0).astype(int)

    return out.dropna().reset_index(drop=True)


def _regression_metrics(y_true, y_pred) -> dict[str, float]:
    return {
        "mae": round(float(mean_absolute_error(y_true, y_pred)), 4),
        "rmse": round(float(math.sqrt(mean_squared_error(y_true, y_pred))), 4),
        "r2": round(float(r2_score(y_true, y_pred)), 4),
    }


def _clf_metrics(y_true, y_pred) -> dict[str, float]:
    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
    }


def train_and_evaluate() -> dict:
    raw = generate_synthetic_dataset()
    df = engineer_features(raw)

    # Chronological global split: 70% train, 15% val, 15% test (strictly by timestamp)
    unique_ts = np.sort(df["ts"].unique())
    t_train_end = unique_ts[int(len(unique_ts) * 0.70)]
    t_val_end = unique_ts[int(len(unique_ts) * 0.85)]

    train_df = df[df["ts"] <= t_train_end]
    val_df = df[(df["ts"] > t_train_end) & (df["ts"] <= t_val_end)]
    test_df = df[df["ts"] > t_val_end]

    print(f"Chronological split -> train: {len(train_df)}, val: {len(val_df)}, test: {len(test_df)}")

    X_train = train_df[FEATURE_COLUMNS].values
    X_val = val_df[FEATURE_COLUMNS].values
    X_test = test_df[FEATURE_COLUMNS].values

    metadata = {
        "version": "1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_disclosure": DATASET_DISCLOSURE,
        "split_strategy": "Chronological 70/15/15 by UTC timestamp (zero future leakage)",
        "rows": {"train": len(train_df), "val": len(val_df), "test": len(test_df)},
        "features": FEATURE_COLUMNS,
        "horizons": {},
    }

    for horizon in (6, 12, 24):
        y_tr = train_df[f"target_do_{horizon}h"].values
        y_va = val_df[f"target_do_{horizon}h"].values
        y_te = test_df[f"target_do_{horizon}h"].values

        yc_tr = train_df[f"target_hypoxia_{horizon}h"].values
        yc_te = test_df[f"target_hypoxia_{horizon}h"].values

        # 1. Persistence baseline (predict future DO == current DO)
        pers_pred = test_df["dissolved_oxygen"].values
        pers_metrics = _regression_metrics(y_te, pers_pred)

        # 2. Linear Regression (Ridge)
        lr = Pipeline([("scaler", StandardScaler()), ("ridge", Ridge(alpha=1.0))])
        lr.fit(X_train, y_tr)
        lr_pred = np.clip(lr.predict(X_test), 0.1, 10.0)
        lr_metrics = _regression_metrics(y_te, lr_pred)

        lr_clf = Pipeline([("scaler", StandardScaler()), ("logit", LogisticRegression(max_iter=500, class_weight="balanced"))])
        lr_clf.fit(X_train, yc_tr)
        lr_c_metrics = _clf_metrics(yc_te, lr_clf.predict(X_test))

        # 3. Random Forest
        rf = RandomForestRegressor(n_estimators=120, max_depth=12, min_samples_leaf=4, random_state=42, n_jobs=-1)
        rf.fit(X_train, y_tr)
        rf_pred = np.clip(rf.predict(X_test), 0.1, 10.0)
        rf_metrics = _regression_metrics(y_te, rf_pred)

        rf_clf = RandomForestClassifier(n_estimators=120, max_depth=12, class_weight="balanced", random_state=42, n_jobs=-1)
        rf_clf.fit(X_train, yc_tr)
        rf_c_metrics = _clf_metrics(yc_te, rf_clf.predict(X_test))

        # 4. XGBoost (primary model)
        xgb = XGBRegressor(
            n_estimators=220,
            max_depth=5,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            early_stopping_rounds=20,
            random_state=42,
            n_jobs=-1,
        )
        xgb.fit(X_train, y_tr, eval_set=[(X_val, y_va)], verbose=False)
        xgb_pred = np.clip(xgb.predict(X_test), 0.1, 10.0)
        xgb_metrics = _regression_metrics(y_te, xgb_pred)
        # Empirical residual std for honest prediction uncertainty band (±1.28 * sigma ~ 80% interval)
        resid_std = float(np.std(y_te - xgb_pred))

        scale_pos = float(max(1.0, (yc_tr == 0).sum() / max(1, (yc_tr == 1).sum())))
        xgb_clf = XGBClassifier(
            n_estimators=180,
            max_depth=4,
            learning_rate=0.05,
            subsample=0.85,
            colsample_bytree=0.85,
            scale_pos_weight=scale_pos,
            eval_metric="logloss",
            random_state=42,
            n_jobs=-1,
        )
        xgb_clf.fit(X_train, yc_tr, verbose=False)
        xgb_c_metrics = _clf_metrics(yc_te, xgb_clf.predict(X_test))

        # Persist winning artifacts
        joblib.dump(xgb, ARTIFACTS_DIR / f"xgb_do_{horizon}h.joblib")
        joblib.dump(xgb_clf, ARTIFACTS_DIR / f"xgb_hypoxia_clf_{horizon}h.joblib")

        # Feature importances sorted descending
        imp_pairs = sorted(
            zip(FEATURE_COLUMNS, xgb.feature_importances_.tolist()),
            key=lambda kv: kv[1],
            reverse=True,
        )
        feat_importance = {k: round(float(v), 4) for k, v in imp_pairs[:12]}

        metadata["horizons"][str(horizon)] = {
            "residual_std": round(resid_std, 4),
            "feature_importance": feat_importance,
            "models": {
                "persistence": {
                    "model_name": "Persistence Baseline",
                    "algorithm": "Naive y(t+h) = y(t)",
                    "regression": pers_metrics,
                    "classification": None,
                },
                "linear_regression": {
                    "model_name": "Ridge Linear Regression",
                    "algorithm": "Ridge / LogisticRegression",
                    "regression": lr_metrics,
                    "classification": lr_c_metrics,
                },
                "random_forest": {
                    "model_name": "Random Forest",
                    "algorithm": "RandomForestRegressor / Classifier",
                    "regression": rf_metrics,
                    "classification": rf_c_metrics,
                },
                "xgboost": {
                    "model_name": "XGBoost Forecaster",
                    "algorithm": "XGBRegressor / XGBClassifier",
                    "regression": xgb_metrics,
                    "classification": xgb_c_metrics,
                },
            },
        }
        print(
            f"[+{horizon:2d}h] XGB RMSE={xgb_metrics['rmse']:.3f} R2={xgb_metrics['r2']:.3f} "
            f"F1={xgb_c_metrics['f1']:.3f} | RF RMSE={rf_metrics['rmse']:.3f} | "
            f"LR RMSE={lr_metrics['rmse']:.3f} | Pers RMSE={pers_metrics['rmse']:.3f}"
        )

    meta_path = ARTIFACTS_DIR / "model_metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Saved model metadata: {meta_path}")
    return metadata


if __name__ == "__main__":
    train_and_evaluate()
