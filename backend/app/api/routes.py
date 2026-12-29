"""FastAPI REST endpoints for ABYSS."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from app.adapters.providers import OpenMeteoMarineAdapter, get_all_adapter_statuses
from app.core.config import settings
from app.db.session import get_db
from app.models.schema import (
    Alert,
    DataSource,
    EcologicalIncident,
    EnvironmentalReading,
    GeographicalRegion,
    MLModel,
    MarineSpecies,
    MonitoringStation,
    Prediction,
    SensorDevice,
    SimulationParameter,
    SimulationResult,
    SimulationRun,
)
from app.services.alert_engine import evaluate_reading_alerts
from app.services.ml_service import ml_service
from app.services.simulation_engine import (
    PRESET_SCENARIOS,
    SimulationInput,
    classify_do_risk,
    compare_simulations,
    run_simulation,
)

router = APIRouter()


# ---------- Pydantic Request Schemas ----------

class SimulationRequest(BaseModel):
    name: str = Field(default="Custom Scenario", max_length=160)
    preset_key: str | None = None
    station_id: int | None = None
    temperature_c: float = Field(ge=15.0, le=40.0, default=29.2)
    algal_conc_ug_l: float = Field(ge=0.0, le=80.0, default=4.2)
    nutrient_index: float = Field(ge=0.0, le=1.0, default=0.35)
    salinity_psu: float = Field(ge=15.0, le=42.0, default=34.4)
    circulation_ms: float = Field(ge=0.01, le=2.0, default=0.38)
    wind_speed_ms: float = Field(ge=0.1, le=25.0, default=4.8)
    initial_do_mg_l: float = Field(ge=0.2, le=12.0, default=6.2)
    depth_m: float = Field(ge=1.5, le=30.0, default=4.5)
    duration_hours: int = Field(ge=6, le=120, default=48)
    time_step_hours: float = Field(ge=0.5, le=2.0, default=1.0)
    save: bool = False


class CompareRequest(BaseModel):
    baseline: SimulationRequest
    modified: SimulationRequest


class SensorIngestPayload(BaseModel):
    device_uid: str = Field(..., min_length=3, max_length=80)
    station_code: str = Field(..., min_length=3, max_length=40)
    hardware_type: str = Field(default="ESP32-DO-SENSOR", max_length=60)
    timestamp: datetime | None = None
    depth_m: float = Field(default=2.0, ge=0.0, le=100.0)
    dissolved_oxygen: float | None = Field(default=None, ge=0.0, le=20.0)
    temperature_c: float | None = Field(default=None, ge=-2.0, le=45.0)
    salinity_psu: float | None = Field(default=None, ge=0.0, le=50.0)
    ph: float | None = Field(default=None, ge=4.0, le=10.0)
    turbidity_ntu: float | None = Field(default=None, ge=0.0, le=500.0)
    chlorophyll_ug_l: float | None = Field(default=None, ge=0.0, le=200.0)


# ---------- Health & Metadata ----------

@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, Any]:
    station_count = db.scalar(select(func.count(MonitoringStation.id))) or 0
    reading_count = db.scalar(select(func.count(EnvironmentalReading.id))) or 0
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "database_dialect": "sqlite" if settings.is_sqlite else "postgresql+postgis",
        "stations": station_count,
        "readings": reading_count,
        "ml_loaded": ml_service.load(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/overview")
def get_overview(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Summary metrics for landing / header strips (derived strictly from DB)."""
    stations = list(db.scalars(select(MonitoringStation)).all())
    latest_dos = []
    hypoxic_count = 0
    for st in stations:
        r = db.scalars(
            select(EnvironmentalReading)
            .where(EnvironmentalReading.station_id == st.id, EnvironmentalReading.is_forecast.is_(False))
            .order_by(EnvironmentalReading.recorded_at.desc())
        ).first()
        if r and r.dissolved_oxygen is not None:
            latest_dos.append(r.dissolved_oxygen)
            if r.dissolved_oxygen < 3.0:
                hypoxic_count += 1

    active_alerts = db.scalar(select(func.count(Alert.id)).where(Alert.status == "ACTIVE")) or 0
    incidents = db.scalar(select(func.count(EcologicalIncident.id))) or 0
    sim_runs = db.scalar(select(func.count(SimulationRun.id))) or 0
    readings_total = db.scalar(select(func.count(EnvironmentalReading.id))) or 0

    return {
        "station_count": len(stations),
        "hypoxic_stations": hypoxic_count,
        "avg_dissolved_oxygen": round(sum(latest_dos) / len(latest_dos), 2) if latest_dos else None,
        "min_dissolved_oxygen": round(min(latest_dos), 2) if latest_dos else None,
        "active_alerts": active_alerts,
        "historical_incidents": incidents,
        "saved_simulations": sim_runs,
        "total_readings": readings_total,
        "primary_data_mode": "SIMULATED",
        "data_notice": "Gulf of Mannar real-time DO sensors are unavailable without credentials/hardware; displaying local historical/simulated replay.",
    }


# ---------- Stations, Regions, Incidents & Species ----------

@router.get("/regions")
def list_regions(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    regions = db.scalars(select(GeographicalRegion)).all()
    return [
        {
            "id": r.id,
            "code": r.code,
            "name": r.name,
            "region_type": r.region_type,
            "description": r.description,
            "area_km2": r.area_km2,
            "is_protected": r.is_protected,
            "source_note": r.source_note,
            "boundary_geojson": r.boundary_geojson,
        }
        for r in regions
    ]


@router.get("/incidents")
def list_incidents(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.scalars(select(EcologicalIncident).order_by(EcologicalIncident.start_date.asc())).all()
    return [
        {
            "id": i.id,
            "title": i.title,
            "incident_type": i.incident_type,
            "severity": i.severity,
            "start_date": i.start_date.isoformat(),
            "end_date": i.end_date.isoformat() if i.end_date else None,
            "min_observed_do": i.min_observed_do,
            "peak_temp_c": i.peak_temp_c,
            "causative_organism": i.causative_organism,
            "affected_locations": i.affected_locations,
            "ecological_impact": i.ecological_impact,
            "economic_impact": i.economic_impact,
            "reference_url": i.reference_url,
            "data_mode": i.data_mode,
        }
        for i in items
    ]


@router.get("/species")
def list_species(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    items = db.scalars(select(MarineSpecies).order_by(MarineSpecies.common_name.asc())).all()
    return [
        {
            "id": s.id,
            "common_name": s.common_name,
            "scientific_name": s.scientific_name,
            "category": s.category,
            "min_do_tolerance": s.min_do_tolerance,
            "temp_range_c": s.temp_range_c,
            "conservation_status": s.conservation_status,
            "ecological_role": s.ecological_role,
            "reference_source": s.reference_source,
        }
        for s in items
    ]


@router.get("/stations")
def list_stations(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """Return all monitoring stations enriched with their latest reading and risk status."""
    stations = db.scalars(select(MonitoringStation).order_by(MonitoringStation.id)).all()
    out = []
    for st in stations:
        latest = db.scalars(
            select(EnvironmentalReading)
            .where(EnvironmentalReading.station_id == st.id, EnvironmentalReading.is_forecast.is_(False))
            .order_by(EnvironmentalReading.recorded_at.desc())
        ).first()
        src = db.get(DataSource, latest.source_id) if latest else None
        do_val = latest.dissolved_oxygen if latest else None
        out.append(
            {
                "id": st.id,
                "station_code": st.station_code,
                "name": st.name,
                "locality": st.locality,
                "region_id": st.region_id,
                "latitude": st.latitude,
                "longitude": st.longitude,
                "depth_m": st.depth_m,
                "station_type": st.station_type,
                "status": st.status,
                "description": st.description,
                "latest_reading": {
                    "recorded_at": latest.recorded_at.isoformat(),
                    "data_mode": latest.data_mode,
                    "source_name": src.name if src else "Local Replay",
                    "dissolved_oxygen": latest.dissolved_oxygen,
                    "temperature_c": latest.temperature_c,
                    "salinity_psu": latest.salinity_psu,
                    "ph": latest.ph,
                    "chlorophyll_ug_l": latest.chlorophyll_ug_l,
                    "turbidity_ntu": latest.turbidity_ntu,
                    "current_speed_ms": latest.current_speed_ms,
                    "current_dir_deg": latest.current_dir_deg,
                    "wind_speed_ms": latest.wind_speed_ms,
                    "wave_height_m": latest.wave_height_m,
                    "ammonia_mg_l": latest.ammonia_mg_l,
                    "risk_level": classify_do_risk(do_val) if do_val is not None else "NORMAL",
                }
                if latest
                else None,
            }
        )
    return out


@router.get("/stations/{station_id}/timeline")
def get_station_timeline(
    station_id: int,
    hours_back: int = Query(default=24, ge=6, le=72),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return synchronized -24h historical readings + +6h/+12h/+24h ML forecast points."""
    station = db.get(MonitoringStation, station_id)
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")

    readings = list(
        db.scalars(
            select(EnvironmentalReading)
            .where(EnvironmentalReading.station_id == station_id, EnvironmentalReading.is_forecast.is_(False))
            .order_by(EnvironmentalReading.recorded_at.desc())
            .limit(max(24, hours_back + 1))
        ).all()
    )
    readings.reverse()
    if not readings:
        raise HTTPException(status_code=404, detail="No readings available for station")

    ml_out = ml_service.predict_station(readings, station.depth_m)
    history = [
        {
            "offset_hours": -(len(readings) - 1 - i),
            "recorded_at": r.recorded_at.isoformat(),
            "is_forecast": False,
            "data_mode": r.data_mode,
            "dissolved_oxygen": r.dissolved_oxygen,
            "temperature_c": r.temperature_c,
            "salinity_psu": r.salinity_psu,
            "ph": r.ph,
            "chlorophyll_ug_l": r.chlorophyll_ug_l,
            "turbidity_ntu": r.turbidity_ntu,
            "current_speed_ms": r.current_speed_ms,
            "wind_speed_ms": r.wind_speed_ms,
            "risk_level": classify_do_risk(r.dissolved_oxygen or 5.5),
        }
        for i, r in enumerate(readings[-hours_back - 1 :])
    ]

    latest = readings[-1]
    base_ts = latest.recorded_at
    forecast_points = []
    for fc in ml_out.get("forecasts", []):
        from datetime import timedelta
        target = base_ts + timedelta(hours=fc["horizon_hours"])
        forecast_points.append(
            {
                "offset_hours": fc["horizon_hours"],
                "recorded_at": target.isoformat(),
                "is_forecast": True,
                "data_mode": "SIMULATED",
                "dissolved_oxygen": fc["predicted_do"],
                "lower_bound_do": fc["lower_bound_do"],
                "upper_bound_do": fc["upper_bound_do"],
                "hypoxia_probability": fc["hypoxia_probability"],
                "temperature_c": latest.temperature_c,
                "salinity_psu": latest.salinity_psu,
                "ph": latest.ph,
                "chlorophyll_ug_l": latest.chlorophyll_ug_l,
                "turbidity_ntu": latest.turbidity_ntu,
                "current_speed_ms": latest.current_speed_ms,
                "wind_speed_ms": latest.wind_speed_ms,
                "risk_level": fc["risk_level"],
            }
        )

    # Dynamic plain-language summary
    cross_h = ml_out.get("threshold_crossing_hours")
    min_pred = ml_out.get("predicted_min_do")
    curr_do = ml_out.get("current_do")
    if cross_h == 0.0:
        plain = f"Dissolved oxygen is currently critical ({curr_do:.2f} mg/L < 2.0 mg/L) and requires urgent monitoring."
    elif cross_h is not None:
        plain = f"Under current conditions, oxygen is projected to fall below 2.0 mg/L within {cross_h:.1f} hours."
    elif min_pred is not None and min_pred < 3.0:
        plain = f"Oxygen is trending downward toward a projected minimum of {min_pred:.2f} mg/L (Warning band) over the next 24 hours."
    elif min_pred is not None and min_pred < 5.0:
        plain = f"Moderate oxygen stress expected over the next 24 hours (projected minimum {min_pred:.2f} mg/L, Watch band)."
    else:
        plain = f"Conditions remain well-oxygenated with projected levels staying above 5.0 mg/L (min {min_pred:.2f} mg/L)."

    return {
        "station": {
            "id": station.id,
            "station_code": station.station_code,
            "name": station.name,
            "locality": station.locality,
            "latitude": station.latitude,
            "longitude": station.longitude,
            "depth_m": station.depth_m,
        },
        "summary": plain,
        "prediction": ml_out,
        "timeline": history + forecast_points,
    }


# ---------- Data Sources & Live Open-Meteo ----------

@router.get("/data-sources")
async def get_data_sources(db: Session = Depends(get_db)) -> dict[str, Any]:
    db_sources = db.scalars(select(DataSource).order_by(DataSource.id)).all()
    adapters = await get_all_adapter_statuses()
    return {
        "registry": [
            {
                "id": s.id,
                "code": s.code,
                "name": s.name,
                "provider": s.provider,
                "data_mode": s.data_mode,
                "base_url": s.base_url,
                "coverage_notes": s.coverage_notes,
                "parameters": s.parameters_json,
                "requires_auth": s.requires_auth,
                "is_active": s.is_active,
                "attribution": s.attribution,
            }
            for s in db_sources
        ],
        "live_adapter_checks": adapters,
    }


@router.get("/live/open-meteo/{station_id}")
async def fetch_open_meteo_for_station(station_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    st = db.get(MonitoringStation, station_id)
    if not st:
        raise HTTPException(status_code=404, detail="Station not found")
    adapter = OpenMeteoMarineAdapter()
    snap = await adapter.fetch_station_snapshot(st.latitude, st.longitude)
    if not snap:
        return {"available": False, "station_code": st.station_code, "message": "Open-Meteo Marine API unreachable; offline fallback active."}
    return {"available": True, "station_code": st.station_code, "data": snap}


# ---------- ML Predictions & Metrics ----------

@router.get("/ml/models")
def get_ml_models(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.scalars(select(MLModel).order_by(MLModel.horizon_hours, MLModel.rmse)).all()
    meta = ml_service.metadata
    return {
        "metadata": meta,
        "models": [
            {
                "id": m.id,
                "model_name": m.model_name,
                "algorithm": m.algorithm,
                "version": m.version,
                "horizon_hours": m.horizon_hours,
                "mae": m.mae,
                "rmse": m.rmse,
                "r2_score": m.r2_score,
                "precision_score": m.precision_score,
                "recall_score": m.recall_score,
                "f1_score": m.f1_score,
                "training_rows": m.training_rows,
                "feature_importance": m.feature_importance,
                "dataset_disclosure": m.dataset_disclosure,
                "is_active": m.is_active,
            }
            for m in rows
        ],
    }


@router.get("/predictions/{station_id}")
def get_station_prediction(station_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    return get_station_timeline(station_id=station_id, hours_back=24, db=db)


# ---------- Scenario Lab (Mass-Balance Simulation Engine) ----------

@router.get("/simulations/presets")
def get_simulation_presets() -> dict[str, Any]:
    return {
        key: {
            "key": key,
            "name": v["name"],
            "description": v["description"],
            "params": v["params"].__dict__,
        }
        for key, v in PRESET_SCENARIOS.items()
    }


@router.post("/simulations/run")
def execute_simulation(req: SimulationRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    sim_in = SimulationInput(
        temperature_c=req.temperature_c,
        algal_conc_ug_l=req.algal_conc_ug_l,
        nutrient_index=req.nutrient_index,
        salinity_psu=req.salinity_psu,
        circulation_ms=req.circulation_ms,
        wind_speed_ms=req.wind_speed_ms,
        initial_do_mg_l=req.initial_do_mg_l,
        depth_m=req.depth_m,
        duration_hours=req.duration_hours,
        time_step_hours=req.time_step_hours,
    )
    result = run_simulation(sim_in)

    if req.save:
        run = SimulationRun(
            run_uid=f"SIM-{uuid.uuid4().hex[:8].upper()}",
            name=req.name,
            preset_key=req.preset_key,
            station_id=req.station_id,
            description=result["summary"],
            duration_hours=req.duration_hours,
            time_step_hours=req.time_step_hours,
            min_do_result=result["min_do_mg_l"],
            final_do_result=result["final_do_mg_l"],
            critical_crossing_h=result["critical_crossing_h"],
            recovery_hours=result["recovery_hours"],
            affected_area_km2=result["affected_area_km2"],
        )
        db.add(run)
        db.flush()
        db.add(
            SimulationParameter(
                simulation_run_id=run.id,
                temperature_c=req.temperature_c,
                algal_conc_ug_l=req.algal_conc_ug_l,
                nutrient_index=req.nutrient_index,
                salinity_psu=req.salinity_psu,
                circulation_ms=req.circulation_ms,
                wind_speed_ms=req.wind_speed_ms,
                initial_do_mg_l=req.initial_do_mg_l,
                depth_m=req.depth_m,
            )
        )
        for pt in result["series"]:
            db.add(
                SimulationResult(
                    simulation_run_id=run.id,
                    step_hour=pt["step_hour"],
                    dissolved_oxygen=pt["dissolved_oxygen"],
                    do_saturation=pt["do_saturation"],
                    photosynthesis_rate=pt["photosynthesis_rate"],
                    respiration_rate=pt["respiration_rate"],
                    decomposition_rate=pt["decomposition_rate"],
                    reaeration_rate=pt["reaeration_rate"],
                    mixing_rate=pt["mixing_rate"],
                    risk_level=pt["risk_level"],
                )
            )
        db.commit()
        result["saved_run_id"] = run.id
        result["saved_run_uid"] = run.run_uid

    return result


@router.post("/simulations/compare")
def compare_two_scenarios(req: CompareRequest) -> dict[str, Any]:
    base_in = SimulationInput(**req.baseline.model_dump(exclude={"name", "preset_key", "station_id", "save"}))
    mod_in = SimulationInput(**req.modified.model_dump(exclude={"name", "preset_key", "station_id", "save"}))
    return compare_simulations(base_in, mod_in)


@router.get("/simulations/history")
def list_saved_simulations(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    runs = db.scalars(select(SimulationRun).order_by(SimulationRun.created_at.desc()).limit(50)).all()
    out = []
    for r in runs:
        p = r.parameters
        out.append(
            {
                "id": r.id,
                "run_uid": r.run_uid,
                "name": r.name,
                "preset_key": r.preset_key,
                "description": r.description,
                "duration_hours": r.duration_hours,
                "min_do_result": r.min_do_result,
                "final_do_result": r.final_do_result,
                "critical_crossing_h": r.critical_crossing_h,
                "recovery_hours": r.recovery_hours,
                "affected_area_km2": r.affected_area_km2,
                "created_at": r.created_at.isoformat(),
                "parameters": {
                    "temperature_c": p.temperature_c,
                    "algal_conc_ug_l": p.algal_conc_ug_l,
                    "nutrient_index": p.nutrient_index,
                    "salinity_psu": p.salinity_psu,
                    "circulation_ms": p.circulation_ms,
                    "wind_speed_ms": p.wind_speed_ms,
                    "initial_do_mg_l": p.initial_do_mg_l,
                    "depth_m": p.depth_m,
                }
                if p
                else None,
            }
        )
    return out


@router.get("/simulations/{run_id}")
def get_simulation_detail(run_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    r = db.get(SimulationRun, run_id)
    if not r:
        raise HTTPException(status_code=404, detail="Simulation run not found")
    p = r.parameters
    return {
        "id": r.id,
        "run_uid": r.run_uid,
        "name": r.name,
        "preset_key": r.preset_key,
        "description": r.description,
        "min_do_result": r.min_do_result,
        "final_do_result": r.final_do_result,
        "critical_crossing_h": r.critical_crossing_h,
        "recovery_hours": r.recovery_hours,
        "affected_area_km2": r.affected_area_km2,
        "created_at": r.created_at.isoformat(),
        "parameters": p.__dict__ if p else None,
        "series": [
            {
                "step_hour": pt.step_hour,
                "dissolved_oxygen": pt.dissolved_oxygen,
                "do_saturation": pt.do_saturation,
                "photosynthesis_rate": pt.photosynthesis_rate,
                "respiration_rate": pt.respiration_rate,
                "decomposition_rate": pt.decomposition_rate,
                "reaeration_rate": pt.reaeration_rate,
                "mixing_rate": pt.mixing_rate,
                "risk_level": pt.risk_level,
            }
            for pt in r.results
        ],
    }


# ---------- Data Explorer ----------

@router.get("/readings")
def query_readings(
    station_id: int | None = None,
    data_mode: str | None = None,
    min_do: float | None = None,
    max_do: float | None = None,
    search: str | None = None,
    sort_by: str = "recorded_at",
    sort_dir: str = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=5, le=100),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = (
        select(EnvironmentalReading, MonitoringStation.station_code, MonitoringStation.name, DataSource.name.label("source_name"))
        .join(MonitoringStation, MonitoringStation.id == EnvironmentalReading.station_id)
        .join(DataSource, DataSource.id == EnvironmentalReading.source_id)
    )
    if station_id:
        stmt = stmt.where(EnvironmentalReading.station_id == station_id)
    if data_mode:
        stmt = stmt.where(EnvironmentalReading.data_mode == data_mode.upper())
    if min_do is not None:
        stmt = stmt.where(EnvironmentalReading.dissolved_oxygen >= min_do)
    if max_do is not None:
        stmt = stmt.where(EnvironmentalReading.dissolved_oxygen <= max_do)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(MonitoringStation.name.ilike(like) | MonitoringStation.station_code.ilike(like))

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    col_map = {
        "recorded_at": EnvironmentalReading.recorded_at,
        "dissolved_oxygen": EnvironmentalReading.dissolved_oxygen,
        "temperature_c": EnvironmentalReading.temperature_c,
        "chlorophyll_ug_l": EnvironmentalReading.chlorophyll_ug_l,
        "salinity_psu": EnvironmentalReading.salinity_psu,
        "ph": EnvironmentalReading.ph,
    }
    order_col = col_map.get(sort_by, EnvironmentalReading.recorded_at)
    stmt = stmt.order_by(asc(order_col) if sort_dir.lower() == "asc" else desc(order_col))
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)

    rows = db.execute(stmt).all()
    items = [
        {
            "id": r.id,
            "station_id": r.station_id,
            "station_code": st_code,
            "station_name": st_name,
            "source_name": src_name,
            "recorded_at": r.recorded_at.isoformat(),
            "depth_m": r.depth_m,
            "data_mode": r.data_mode,
            "dissolved_oxygen": r.dissolved_oxygen,
            "temperature_c": r.temperature_c,
            "salinity_psu": r.salinity_psu,
            "ph": r.ph,
            "chlorophyll_ug_l": r.chlorophyll_ug_l,
            "turbidity_ntu": r.turbidity_ntu,
            "current_speed_ms": r.current_speed_ms,
            "wind_speed_ms": r.wind_speed_ms,
            "risk_level": classify_do_risk(r.dissolved_oxygen) if r.dissolved_oxygen is not None else "NORMAL",
        }
        for r, st_code, st_name, src_name in rows
    ]
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/readings/export")
def export_readings(
    format: str = Query(default="csv", pattern="^(csv|json)$"),
    station_id: int | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(EnvironmentalReading, MonitoringStation.station_code)
        .join(MonitoringStation, MonitoringStation.id == EnvironmentalReading.station_id)
        .order_by(EnvironmentalReading.recorded_at.desc())
        .limit(500)
    )
    if station_id:
        stmt = stmt.where(EnvironmentalReading.station_id == station_id)
    rows = db.execute(stmt).all()

    if format == "json":
        return [
            {
                "station_code": code,
                "recorded_at": r.recorded_at.isoformat(),
                "data_mode": r.data_mode,
                "dissolved_oxygen_mg_l": r.dissolved_oxygen,
                "temperature_c": r.temperature_c,
                "salinity_psu": r.salinity_psu,
                "ph": r.ph,
                "chlorophyll_ug_l": r.chlorophyll_ug_l,
                "turbidity_ntu": r.turbidity_ntu,
                "current_speed_ms": r.current_speed_ms,
                "wind_speed_ms": r.wind_speed_ms,
            }
            for r, code in rows
        ]

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["station_code", "recorded_at", "data_mode", "dissolved_oxygen_mg_l", "temperature_c", "salinity_psu", "ph", "chlorophyll_ug_l", "turbidity_ntu", "current_speed_ms", "wind_speed_ms"])
    for r, code in rows:
        writer.writerow([code, r.recorded_at.isoformat(), r.data_mode, r.dissolved_oxygen, r.temperature_c, r.salinity_psu, r.ph, r.chlorophyll_ug_l, r.turbidity_ntu, r.current_speed_ms, r.wind_speed_ms])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=abyss_gulf_of_mannar_readings.csv"},
    )


@router.post("/readings/import")
async def import_readings_csv(file: UploadFile = File(...), db: Session = Depends(get_db)) -> dict[str, Any]:
    """Import validated CSV readings into the database (tagged HISTORICAL or SIMULATED)."""
    content = (await file.read()).decode("utf-8", errors="ignore")
    reader = csv.DictReader(io.StringIO(content))
    src = db.scalars(select(DataSource).where(DataSource.code == "ABYSS_SIM_LOCAL")).one()
    stations_by_code = {s.station_code: s for s in db.scalars(select(MonitoringStation)).all()}
    imported = 0
    skipped = 0

    for row in reader:
        st = stations_by_code.get((row.get("station_code") or "").strip())
        if not st:
            skipped += 1
            continue
        try:
            ts = datetime.fromisoformat((row.get("recorded_at") or "").replace("Z", "+00:00"))
            mode = (row.get("data_mode") or "HISTORICAL").upper()
            if mode not in ("LIVE", "MODELLED", "HISTORICAL", "SIMULATED"):
                mode = "HISTORICAL"
            db.add(
                EnvironmentalReading(
                    station_id=st.id,
                    source_id=src.id,
                    recorded_at=ts,
                    data_mode=mode,
                    dissolved_oxygen=float(row["dissolved_oxygen_mg_l"]) if row.get("dissolved_oxygen_mg_l") else None,
                    temperature_c=float(row["temperature_c"]) if row.get("temperature_c") else None,
                    salinity_psu=float(row["salinity_psu"]) if row.get("salinity_psu") else None,
                    ph=float(row["ph"]) if row.get("ph") else None,
                    chlorophyll_ug_l=float(row["chlorophyll_ug_l"]) if row.get("chlorophyll_ug_l") else None,
                    turbidity_ntu=float(row["turbidity_ntu"]) if row.get("turbidity_ntu") else None,
                    current_speed_ms=float(row["current_speed_ms"]) if row.get("current_speed_ms") else None,
                    wind_speed_ms=float(row["wind_speed_ms"]) if row.get("wind_speed_ms") else None,
                )
            )
            imported += 1
        except Exception:
            skipped += 1
    db.commit()
    return {"imported": imported, "skipped": skipped}


# ---------- Alerts & Early Warning System ----------

@router.get("/alerts")
def list_alerts(status: str | None = None, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    stmt = (
        select(Alert, MonitoringStation)
        .join(MonitoringStation, MonitoringStation.id == Alert.station_id)
        .order_by(Alert.detected_at.desc())
    )
    if status and status.upper() != "ALL":
        stmt = stmt.where(Alert.status == status.upper())
    rows = db.execute(stmt).all()
    return [
        {
            "id": a.id,
            "alert_uid": a.alert_uid,
            "station_id": st.id,
            "station_code": st.station_code,
            "station_name": st.name,
            "locality": st.locality,
            "alert_type": a.alert_type,
            "severity": a.severity,
            "status": a.status,
            "parameter_name": a.parameter_name,
            "current_value": a.current_value,
            "predicted_value": a.predicted_value,
            "unit": a.unit,
            "message": a.message,
            "suggested_action": a.suggested_action,
            "data_mode": a.data_mode,
            "detected_at": a.detected_at.isoformat(),
            "acknowledged_at": a.acknowledged_at.isoformat() if a.acknowledged_at else None,
            "resolved_at": a.resolved_at.isoformat() if a.resolved_at else None,
        }
        for a, st in rows
    ]


@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "ACKNOWLEDGED"
    alert.acknowledged_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": alert.id, "status": alert.status, "acknowledged_at": alert.acknowledged_at.isoformat()}


@router.post("/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "RESOLVED"
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": alert.id, "status": alert.status, "resolved_at": alert.resolved_at.isoformat()}


# ---------- Hardware Sensor Ingestion (ESP32 / Arduino Ready) ----------

@router.post("/ingest/sensor")
def ingest_hardware_sensor(
    payload: SensorIngestPayload,
    x_api_key: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Accept validated JSON readings from ESP32/Arduino marine monitoring nodes."""
    if x_api_key != settings.sensor_ingest_api_key:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key header")

    station = db.scalars(select(MonitoringStation).where(MonitoringStation.station_code == payload.station_code)).first()
    if not station:
        raise HTTPException(status_code=404, detail=f"Unknown station_code: {payload.station_code}")

    src = db.scalars(select(DataSource).where(DataSource.code == "HARDWARE_IOT")).one()
    device = db.scalars(select(SensorDevice).where(SensorDevice.device_uid == payload.device_uid)).first()
    now = payload.timestamp or datetime.now(timezone.utc)

    if not device:
        device = SensorDevice(
            device_uid=payload.device_uid,
            station_id=station.id,
            hardware_type=payload.hardware_type,
            sensor_params=["DO", "Temp", "Salinity", "pH", "Turbidity"],
            status="ONLINE",
            last_seen_at=now,
        )
        db.add(device)
        db.flush()
    else:
        device.last_seen_at = now
        device.status = "ONLINE"

    reading = EnvironmentalReading(
        station_id=station.id,
        device_id=device.id,
        source_id=src.id,
        recorded_at=now,
        depth_m=payload.depth_m,
        data_mode="LIVE",
        dissolved_oxygen=payload.dissolved_oxygen,
        temperature_c=payload.temperature_c,
        salinity_psu=payload.salinity_psu,
        ph=payload.ph,
        turbidity_ntu=payload.turbidity_ntu,
        chlorophyll_ug_l=payload.chlorophyll_ug_l,
        quality_flag="VALID",
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)

    new_alerts = evaluate_reading_alerts(db, station, reading)
    return {
        "status": "ingested",
        "reading_id": reading.id,
        "station_code": station.station_code,
        "data_mode": "LIVE",
        "alerts_triggered": len(new_alerts),
    }
