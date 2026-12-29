"""Intelligent early warning evaluation engine."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.schema import Alert, EnvironmentalReading, MonitoringStation, Prediction


def _existing_active_alert(db: Session, station_id: int, alert_type: str) -> Alert | None:
    stmt = (
        select(Alert)
        .where(
            Alert.station_id == station_id,
            Alert.alert_type == alert_type,
            Alert.status.in_(["ACTIVE", "ACKNOWLEDGED"]),
        )
        .order_by(Alert.detected_at.desc())
    )
    return db.scalars(stmt).first()


def evaluate_reading_alerts(
    db: Session,
    station: MonitoringStation,
    reading: EnvironmentalReading,
    predicted_do_6h: float | None = None,
) -> list[Alert]:
    """Generate deduplicated alerts from a new environmental reading and optional forecast."""
    created: list[Alert] = []
    now = reading.recorded_at or datetime.now(timezone.utc)

    def _upsert(
        alert_type: str,
        severity: str,
        parameter: str,
        current_val: float | None,
        pred_val: float | None,
        unit: str,
        message: str,
        action: str,
    ):
        existing = _existing_active_alert(db, station.id, alert_type)
        if existing:
            existing.current_value = current_val
            existing.predicted_value = pred_val
            existing.severity = severity
            existing.message = message
            return
        alert = Alert(
            alert_uid=f"ALT-{station.station_code}-{alert_type[:4]}-{uuid.uuid4().hex[:6].upper()}",
            station_id=station.id,
            source_id=reading.source_id,
            alert_type=alert_type,
            severity=severity,
            status="ACTIVE",
            parameter_name=parameter,
            current_value=current_val,
            predicted_value=pred_val,
            unit=unit,
            message=message,
            suggested_action=action,
            data_mode=reading.data_mode,
            detected_at=now,
        )
        db.add(alert)
        created.append(alert)

    # 1. Dissolved oxygen depletion threshold
    if reading.dissolved_oxygen is not None:
        do_val = reading.dissolved_oxygen
        if do_val < 2.0:
            _upsert(
                "OXYGEN_DEPLETION",
                "CRITICAL",
                "dissolved_oxygen",
                round(do_val, 2),
                round(predicted_do_6h, 2) if predicted_do_6h is not None else None,
                "mg/L",
                f"Critical hypoxia detected at {station.name} ({do_val:.2f} mg/L < 2.0 mg/L threshold).",
                "Issue immediate aquaculture aeration advisory and initiate field water-column verification near Mandapam/reef zones.",
            )
        elif do_val < 3.0:
            _upsert(
                "OXYGEN_DEPLETION",
                "WARNING",
                "dissolved_oxygen",
                round(do_val, 2),
                round(predicted_do_6h, 2) if predicted_do_6h is not None else None,
                "mg/L",
                f"Hypoxia warning at {station.name}: dissolved oxygen dropped to {do_val:.2f} mg/L (2–3 mg/L band).",
                "Increase sensor polling frequency, alert nearby sea-cage operators, and monitor tidal flushing trends.",
            )

    # 2. Predicted threshold crossing
    if predicted_do_6h is not None and predicted_do_6h < 2.0 and (reading.dissolved_oxygen or 6.0) >= 2.0:
        _upsert(
            "PREDICTED_CROSSING",
            "WARNING",
            "dissolved_oxygen",
            round(reading.dissolved_oxygen, 2) if reading.dissolved_oxygen is not None else None,
            round(predicted_do_6h, 2),
            "mg/L",
            f"Projected oxygen drop below 2.0 mg/L at {station.name} within 6 hours (forecast: {predicted_do_6h:.2f} mg/L).",
            "Prepare precautionary monitoring boat deployment and notify coastal fisheries stakeholders ahead of overnight respiration peak.",
        )

    # 3. Algal bloom risk
    if reading.chlorophyll_ug_l is not None and reading.chlorophyll_ug_l >= 18.0:
        sev = "CRITICAL" if reading.chlorophyll_ug_l >= 30.0 else "WARNING"
        _upsert(
            "ALGAL_BLOOM_RISK",
            sev,
            "chlorophyll_ug_l",
            round(reading.chlorophyll_ug_l, 2),
            None,
            "µg/L",
            f"Elevated chlorophyll-a ({reading.chlorophyll_ug_l:.1f} µg/L) at {station.name} indicates heightened harmful algal bloom risk.",
            "Inspect satellite ocean color imagery and collect plankton sample to check for Noctiluca scintillans biomass.",
        )

    # 4. Abnormal water temperature
    if reading.temperature_c is not None and reading.temperature_c >= 31.5:
        _upsert(
            "HIGH_TEMPERATURE",
            "WATCH" if reading.temperature_c < 32.5 else "WARNING",
            "temperature_c",
            round(reading.temperature_c, 2),
            None,
            "°C",
            f"Warm surface water anomaly ({reading.temperature_c:.1f} °C) at {station.name} lowers oxygen solubility and increases coral stress.",
            "Cross-check against INCOIS coral bleaching advisories and track stratification / wind speed.",
        )

    # 5. Stale data check
    if reading.data_mode in ("LIVE", "MODELLED"):
        age_sec = (datetime.now(timezone.utc) - (now if now.tzinfo else now.replace(tzinfo=timezone.utc))).total_seconds()
        if age_sec > settings.stale_data_threshold_seconds:
            _upsert(
                "STALE_DATA",
                "INFO",
                "data_age",
                round(age_sec / 60.0, 1),
                None,
                "min",
                f"Telemetry stream at {station.name} has not updated for {int(age_sec // 60)} minutes.",
                "Verify buoy telemetry link, power supply, and provider API health.",
            )

    if created:
        db.commit()
    return created
