"""SQLAlchemy 2.0 ORM models for all 13 ABYSS relational tables.

Compatible with both PostgreSQL+PostGIS (production/Docker) and SQLite (local demo).
"""

from datetime import date, datetime, timezone
from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DataSource(Base):
    __tablename__ = "data_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    provider: Mapped[str] = mapped_column(String(120), nullable=False)
    data_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    base_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    coverage_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    parameters_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    requires_auth: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    update_freq_sec: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    attribution: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    readings: Mapped[list["EnvironmentalReading"]] = relationship(back_populates="source")

    __table_args__ = (
        CheckConstraint("data_mode IN ('LIVE','MODELLED','HISTORICAL','SIMULATED')", name="ck_ds_mode"),
    )


class GeographicalRegion(Base):
    __tablename__ = "geographical_regions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    region_type: Mapped[str] = mapped_column(String(40), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    area_km2: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_protected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    boundary_wkt: Mapped[str | None] = mapped_column(Text, nullable=True)
    boundary_geojson: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    stations: Mapped[list["MonitoringStation"]] = relationship(back_populates="region")
    species: Mapped[list["MarineSpecies"]] = relationship(back_populates="region")
    incidents: Mapped[list["EcologicalIncident"]] = relationship(back_populates="region")

    __table_args__ = (
        CheckConstraint("area_km2 IS NULL OR area_km2 > 0", name="ck_region_area_pos"),
    )


class MonitoringStation(Base):
    __tablename__ = "monitoring_stations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    station_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    locality: Mapped[str] = mapped_column(String(100), nullable=False)
    region_id: Mapped[int | None] = mapped_column(ForeignKey("geographical_regions.id", ondelete="SET NULL"), nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    depth_m: Mapped[float] = mapped_column(Float, nullable=False)
    station_type: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    installed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    region: Mapped[GeographicalRegion | None] = relationship(back_populates="stations")
    devices: Mapped[list["SensorDevice"]] = relationship(back_populates="station", cascade="all, delete-orphan")
    readings: Mapped[list["EnvironmentalReading"]] = relationship(back_populates="station", cascade="all, delete-orphan")
    predictions: Mapped[list["Prediction"]] = relationship(back_populates="station", cascade="all, delete-orphan")
    alerts: Mapped[list["Alert"]] = relationship(back_populates="station", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_station_lat"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_station_lon"),
        CheckConstraint("depth_m >= 0", name="ck_station_depth"),
        Index("idx_stations_region", "region_id"),
    )


class SensorDevice(Base):
    __tablename__ = "sensor_devices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_uid: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("monitoring_stations.id", ondelete="CASCADE"), nullable=False)
    hardware_type: Mapped[str] = mapped_column(String(60), nullable=False)
    sensor_params: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    firmware_ver: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="SIMULATED", nullable=False)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    calibration_due: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    station: Mapped[MonitoringStation] = relationship(back_populates="devices")


class EnvironmentalReading(Base):
    __tablename__ = "environmental_readings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("monitoring_stations.id", ondelete="CASCADE"), nullable=False)
    device_id: Mapped[int | None] = mapped_column(ForeignKey("sensor_devices.id", ondelete="SET NULL"), nullable=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id", ondelete="RESTRICT"), nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    depth_m: Mapped[float] = mapped_column(Float, default=2.0, nullable=False)
    data_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    dissolved_oxygen: Mapped[float | None] = mapped_column(Float, nullable=True)
    temperature_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    salinity_psu: Mapped[float | None] = mapped_column(Float, nullable=True)
    ph: Mapped[float | None] = mapped_column(Float, nullable=True)
    chlorophyll_ug_l: Mapped[float | None] = mapped_column(Float, nullable=True)
    turbidity_ntu: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_speed_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_dir_deg: Mapped[float | None] = mapped_column(Float, nullable=True)
    wind_speed_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    wave_height_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    ammonia_mg_l: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_forecast: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    quality_flag: Mapped[str] = mapped_column(String(20), default="VALID", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    station: Mapped[MonitoringStation] = relationship(back_populates="readings")
    source: Mapped[DataSource] = relationship(back_populates="readings")

    __table_args__ = (
        CheckConstraint("data_mode IN ('LIVE','MODELLED','HISTORICAL','SIMULATED')", name="ck_reading_mode"),
        CheckConstraint("dissolved_oxygen IS NULL OR (dissolved_oxygen BETWEEN 0 AND 20)", name="ck_reading_do"),
        CheckConstraint("temperature_c IS NULL OR (temperature_c BETWEEN -2 AND 45)", name="ck_reading_temp"),
        CheckConstraint("salinity_psu IS NULL OR (salinity_psu BETWEEN 0 AND 50)", name="ck_reading_sal"),
        CheckConstraint("ph IS NULL OR (ph BETWEEN 4 AND 10)", name="ck_reading_ph"),
        Index("idx_env_readings_station_time", "station_id", "recorded_at"),
        Index("idx_env_readings_mode_time", "data_mode", "recorded_at"),
    )


class MarineSpecies(Base):
    __tablename__ = "marine_species"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    common_name: Mapped[str] = mapped_column(String(120), nullable=False)
    scientific_name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    region_id: Mapped[int | None] = mapped_column(ForeignKey("geographical_regions.id", ondelete="SET NULL"), nullable=True)
    min_do_tolerance: Mapped[float | None] = mapped_column(Float, nullable=True)
    temp_range_c: Mapped[str | None] = mapped_column(String(40), nullable=True)
    conservation_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ecological_role: Mapped[str | None] = mapped_column(Text, nullable=True)
    reference_source: Mapped[str | None] = mapped_column(Text, nullable=True)

    region: Mapped[GeographicalRegion | None] = relationship(back_populates="species")


class EcologicalIncident(Base):
    __tablename__ = "ecological_incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    region_id: Mapped[int | None] = mapped_column(ForeignKey("geographical_regions.id", ondelete="SET NULL"), nullable=True)
    incident_type: Mapped[str] = mapped_column(String(50), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    min_observed_do: Mapped[float | None] = mapped_column(Float, nullable=True)
    peak_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    causative_organism: Mapped[str | None] = mapped_column(String(120), nullable=True)
    affected_locations: Mapped[str | None] = mapped_column(Text, nullable=True)
    ecological_impact: Mapped[str] = mapped_column(Text, nullable=False)
    economic_impact: Mapped[str | None] = mapped_column(Text, nullable=True)
    reference_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    data_mode: Mapped[str] = mapped_column(String(20), default="HISTORICAL", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    region: Mapped[GeographicalRegion | None] = relationship(back_populates="incidents")


class MLModel(Base):
    __tablename__ = "ml_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)
    algorithm: Mapped[str] = mapped_column(String(60), nullable=False)
    version: Mapped[str] = mapped_column(String(40), nullable=False)
    horizon_hours: Mapped[int] = mapped_column(Integer, nullable=False)
    task_type: Mapped[str] = mapped_column(String(30), nullable=False)
    mae: Mapped[float | None] = mapped_column(Float, nullable=True)
    rmse: Mapped[float | None] = mapped_column(Float, nullable=True)
    r2_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    precision_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    recall_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    f1_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    training_rows: Mapped[int] = mapped_column(Integer, nullable=False)
    feature_names_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    feature_importance: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    dataset_disclosure: Mapped[str] = mapped_column(Text, nullable=False)
    artifact_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    trained_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    predictions: Mapped[list["Prediction"]] = relationship(back_populates="model")

    __table_args__ = (
        UniqueConstraint("model_name", "version", "horizon_hours", name="uq_model_version_horizon"),
        CheckConstraint("horizon_hours IN (6, 12, 24)", name="ck_model_horizon"),
    )


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("monitoring_stations.id", ondelete="CASCADE"), nullable=False)
    model_id: Mapped[int] = mapped_column(ForeignKey("ml_models.id", ondelete="RESTRICT"), nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    target_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    horizon_hours: Mapped[int] = mapped_column(Integer, nullable=False)
    predicted_do: Mapped[float] = mapped_column(Float, nullable=False)
    lower_bound_do: Mapped[float | None] = mapped_column(Float, nullable=True)
    upper_bound_do: Mapped[float | None] = mapped_column(Float, nullable=True)
    hypoxia_probability: Mapped[float | None] = mapped_column(Float, nullable=True)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)
    actual_do: Mapped[float | None] = mapped_column(Float, nullable=True)
    data_mode: Mapped[str] = mapped_column(String(20), default="SIMULATED", nullable=False)
    explanation_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    station: Mapped[MonitoringStation] = relationship(back_populates="predictions")
    model: Mapped[MLModel] = relationship(back_populates="predictions")

    __table_args__ = (
        Index("idx_predictions_station_target", "station_id", "target_time"),
    )


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_uid: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    preset_key: Mapped[str | None] = mapped_column(String(60), nullable=True)
    station_id: Mapped[int | None] = mapped_column(ForeignKey("monitoring_stations.id", ondelete="SET NULL"), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_hours: Mapped[int] = mapped_column(Integer, default=48, nullable=False)
    time_step_hours: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    min_do_result: Mapped[float | None] = mapped_column(Float, nullable=True)
    final_do_result: Mapped[float | None] = mapped_column(Float, nullable=True)
    critical_crossing_h: Mapped[float | None] = mapped_column(Float, nullable=True)
    recovery_hours: Mapped[float | None] = mapped_column(Float, nullable=True)
    affected_area_km2: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    parameters: Mapped["SimulationParameter"] = relationship(
        back_populates="simulation_run", uselist=False, cascade="all, delete-orphan"
    )
    results: Mapped[list["SimulationResult"]] = relationship(
        back_populates="simulation_run", cascade="all, delete-orphan", order_by="SimulationResult.step_hour"
    )


class SimulationParameter(Base):
    __tablename__ = "simulation_parameters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    simulation_run_id: Mapped[int] = mapped_column(
        ForeignKey("simulation_runs.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    temperature_c: Mapped[float] = mapped_column(Float, nullable=False)
    algal_conc_ug_l: Mapped[float] = mapped_column(Float, nullable=False)
    nutrient_index: Mapped[float] = mapped_column(Float, nullable=False)
    salinity_psu: Mapped[float] = mapped_column(Float, nullable=False)
    circulation_ms: Mapped[float] = mapped_column(Float, nullable=False)
    wind_speed_ms: Mapped[float] = mapped_column(Float, nullable=False)
    initial_do_mg_l: Mapped[float] = mapped_column(Float, nullable=False)
    depth_m: Mapped[float] = mapped_column(Float, default=4.0, nullable=False)

    simulation_run: Mapped[SimulationRun] = relationship(back_populates="parameters")


class SimulationResult(Base):
    __tablename__ = "simulation_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    simulation_run_id: Mapped[int] = mapped_column(
        ForeignKey("simulation_runs.id", ondelete="CASCADE"), nullable=False
    )
    step_hour: Mapped[float] = mapped_column(Float, nullable=False)
    dissolved_oxygen: Mapped[float] = mapped_column(Float, nullable=False)
    do_saturation: Mapped[float] = mapped_column(Float, nullable=False)
    photosynthesis_rate: Mapped[float] = mapped_column(Float, nullable=False)
    respiration_rate: Mapped[float] = mapped_column(Float, nullable=False)
    decomposition_rate: Mapped[float] = mapped_column(Float, nullable=False)
    reaeration_rate: Mapped[float] = mapped_column(Float, nullable=False)
    mixing_rate: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)

    simulation_run: Mapped[SimulationRun] = relationship(back_populates="results")

    __table_args__ = (
        Index("idx_sim_results_run_hour", "simulation_run_id", "step_hour"),
    )


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    alert_uid: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("monitoring_stations.id", ondelete="CASCADE"), nullable=False)
    source_id: Mapped[int | None] = mapped_column(ForeignKey("data_sources.id", ondelete="SET NULL"), nullable=True)
    alert_type: Mapped[str] = mapped_column(String(40), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE", nullable=False)
    parameter_name: Mapped[str] = mapped_column(String(60), nullable=False)
    current_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    predicted_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_action: Mapped[str] = mapped_column(Text, nullable=False)
    data_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    station: Mapped[MonitoringStation] = relationship(back_populates="alerts")

    __table_args__ = (
        Index("idx_alerts_status_severity", "status", "severity", "detected_at"),
    )
