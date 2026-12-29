-- ============================================================================
-- ABYSS — PostgreSQL + PostGIS Relational Schema
-- Gulf of Mannar Marine Ecosystem Digital Twin
-- Team OrginW | SDG 14 – Life Below Water
-- ============================================================================
-- Requires PostgreSQL 15+ with PostGIS 3.x extension enabled.
-- Note: For zero-setup local development without Docker/PostgreSQL, the
-- FastAPI backend runs the exact same logical schema via SQLAlchemy on SQLite.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enumerated domain types (represented as CHECK constraints for cross-DB parity)

-- 1. data_sources
CREATE TABLE IF NOT EXISTS data_sources (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(50) UNIQUE NOT NULL,
    name            VARCHAR(150) NOT NULL,
    provider        VARCHAR(120) NOT NULL,
    data_mode       VARCHAR(20) NOT NULL CHECK (data_mode IN ('LIVE', 'MODELLED', 'HISTORICAL', 'SIMULATED')),
    base_url        TEXT,
    coverage_notes  TEXT,
    parameters_json JSONB DEFAULT '[]'::jsonb,
    requires_auth   BOOLEAN NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    update_freq_sec INTEGER,
    last_fetched_at TIMESTAMPTZ,
    attribution     TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. geographical_regions
CREATE TABLE IF NOT EXISTS geographical_regions (
    id              SERIAL PRIMARY KEY,
    code            VARCHAR(50) UNIQUE NOT NULL,
    name            VARCHAR(150) NOT NULL,
    region_type     VARCHAR(40) NOT NULL CHECK (region_type IN ('BIOSPHERE_RESERVE', 'NATIONAL_PARK', 'COASTAL_ZONE', 'REEF_GROUP', 'MONITORING_BASIN')),
    description     TEXT,
    area_km2        DOUBLE PRECISION CHECK (area_km2 > 0),
    is_protected    BOOLEAN NOT NULL DEFAULT FALSE,
    source_note     TEXT,
    boundary_wkt    TEXT,
    geom            GEOGRAPHY(MULTIPOLYGON, 4326),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_geographical_regions_geom ON geographical_regions USING GIST (geom);

-- 3. monitoring_stations
CREATE TABLE IF NOT EXISTS monitoring_stations (
    id              SERIAL PRIMARY KEY,
    station_code    VARCHAR(40) UNIQUE NOT NULL,
    name            VARCHAR(150) NOT NULL,
    locality        VARCHAR(100) NOT NULL,
    region_id       INTEGER REFERENCES geographical_regions(id) ON DELETE SET NULL,
    latitude        DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    depth_m         DOUBLE PRECISION NOT NULL CHECK (depth_m >= 0),
    station_type    VARCHAR(40) NOT NULL CHECK (station_type IN ('BUOY', 'REEF_SENSOR', 'COASTAL_STATION', 'OFFSHORE_ARRAY', 'VIRTUAL_MODEL')),
    status          VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'OFFLINE', 'STALE')),
    description     TEXT,
    geom            GEOGRAPHY(POINT, 4326),
    installed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_monitoring_stations_geom ON monitoring_stations USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_monitoring_stations_region ON monitoring_stations (region_id);

-- 4. sensor_devices
CREATE TABLE IF NOT EXISTS sensor_devices (
    id              SERIAL PRIMARY KEY,
    device_uid      VARCHAR(80) UNIQUE NOT NULL,
    station_id      INTEGER NOT NULL REFERENCES monitoring_stations(id) ON DELETE CASCADE,
    hardware_type   VARCHAR(60) NOT NULL, -- e.g. ESP32-DO-PRO, Arduino-MKR, CMEMS-GRID, SIMULATED-NODE
    sensor_params   JSONB NOT NULL DEFAULT '[]'::jsonb,
    firmware_ver    VARCHAR(40),
    status          VARCHAR(20) NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'DEGRADED', 'OFFLINE', 'SIMULATED')),
    last_seen_at    TIMESTAMPTZ,
    calibration_due TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sensor_devices_station ON sensor_devices (station_id);

-- 5. environmental_readings
CREATE TABLE IF NOT EXISTS environmental_readings (
    id                  BIGSERIAL PRIMARY KEY,
    station_id          INTEGER NOT NULL REFERENCES monitoring_stations(id) ON DELETE CASCADE,
    device_id           INTEGER REFERENCES sensor_devices(id) ON DELETE SET NULL,
    source_id           INTEGER NOT NULL REFERENCES data_sources(id) ON DELETE RESTRICT,
    recorded_at         TIMESTAMPTZ NOT NULL,
    depth_m             DOUBLE PRECISION NOT NULL DEFAULT 2.0 CHECK (depth_m >= 0),
    data_mode           VARCHAR(20) NOT NULL CHECK (data_mode IN ('LIVE', 'MODELLED', 'HISTORICAL', 'SIMULATED')),
    dissolved_oxygen    DOUBLE PRECISION CHECK (dissolved_oxygen BETWEEN 0 AND 20),       -- mg/L
    temperature_c       DOUBLE PRECISION CHECK (temperature_c BETWEEN -2 AND 45),         -- °C
    salinity_psu        DOUBLE PRECISION CHECK (salinity_psu BETWEEN 0 AND 50),           -- PSU
    ph                  DOUBLE PRECISION CHECK (ph BETWEEN 4 AND 10),                     -- pH units
    chlorophyll_ug_l    DOUBLE PRECISION CHECK (chlorophyll_ug_l BETWEEN 0 AND 200),      -- µg/L
    turbidity_ntu       DOUBLE PRECISION CHECK (turbidity_ntu BETWEEN 0 AND 500),         -- NTU
    current_speed_ms    DOUBLE PRECISION CHECK (current_speed_ms BETWEEN 0 AND 10),       -- m/s
    current_dir_deg     DOUBLE PRECISION CHECK (current_dir_deg BETWEEN 0 AND 360),       -- degrees
    wind_speed_ms       DOUBLE PRECISION CHECK (wind_speed_ms BETWEEN 0 AND 80),          -- m/s
    wave_height_m       DOUBLE PRECISION CHECK (wave_height_m BETWEEN 0 AND 25),          -- m
    ammonia_mg_l        DOUBLE PRECISION CHECK (ammonia_mg_l BETWEEN 0 AND 20),           -- mg/L
    is_forecast         BOOLEAN NOT NULL DEFAULT FALSE,
    quality_flag        VARCHAR(20) NOT NULL DEFAULT 'VALID' CHECK (quality_flag IN ('VALID', 'SUSPECT', 'STALE', 'ESTIMATED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_env_readings_station_time ON environmental_readings (station_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_env_readings_mode_time ON environmental_readings (data_mode, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_env_readings_do_low ON environmental_readings (dissolved_oxygen) WHERE dissolved_oxygen < 3.0;

-- 6. marine_species
CREATE TABLE IF NOT EXISTS marine_species (
    id                  SERIAL PRIMARY KEY,
    common_name         VARCHAR(120) NOT NULL,
    scientific_name     VARCHAR(150) UNIQUE NOT NULL,
    category            VARCHAR(40) NOT NULL CHECK (category IN ('CORAL', 'FISH', 'SEAGRASS', 'MAMMAL', 'REPTILE', 'BLOOM_ORGANISM')),
    region_id           INTEGER REFERENCES geographical_regions(id) ON DELETE SET NULL,
    min_do_tolerance    DOUBLE PRECISION CHECK (min_do_tolerance BETWEEN 0 AND 15), -- mg/L
    temp_range_c        VARCHAR(40),
    conservation_status VARCHAR(40),
    ecological_role     TEXT,
    reference_source    TEXT
);

-- 7. ecological_incidents
CREATE TABLE IF NOT EXISTS ecological_incidents (
    id                  SERIAL PRIMARY KEY,
    title               VARCHAR(200) NOT NULL,
    region_id           INTEGER REFERENCES geographical_regions(id) ON DELETE SET NULL,
    incident_type       VARCHAR(50) NOT NULL CHECK (incident_type IN ('ALGAL_BLOOM', 'HYPOXIA', 'CORAL_MORTALITY', 'FISH_KILL', 'THERMAL_STRESS')),
    severity            VARCHAR(20) NOT NULL CHECK (severity IN ('LOW', 'MODERATE', 'HIGH', 'CRITICAL')),
    start_date          DATE NOT NULL,
    end_date            DATE,
    min_observed_do     DOUBLE PRECISION CHECK (min_observed_do BETWEEN 0 AND 20),
    peak_temp_c         DOUBLE PRECISION,
    causative_organism  VARCHAR(120),
    affected_locations  TEXT,
    ecological_impact   TEXT NOT NULL,
    economic_impact     TEXT,
    reference_url       TEXT,
    data_mode           VARCHAR(20) NOT NULL DEFAULT 'HISTORICAL' CHECK (data_mode IN ('HISTORICAL', 'MODELLED', 'SIMULATED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. ml_models
CREATE TABLE IF NOT EXISTS ml_models (
    id                  SERIAL PRIMARY KEY,
    model_name          VARCHAR(100) NOT NULL,
    algorithm           VARCHAR(60) NOT NULL,
    version             VARCHAR(40) NOT NULL,
    horizon_hours       INTEGER NOT NULL CHECK (horizon_hours IN (6, 12, 24)),
    task_type           VARCHAR(30) NOT NULL CHECK (task_type IN ('REGRESSION', 'CLASSIFICATION')),
    mae                 DOUBLE PRECISION,
    rmse                DOUBLE PRECISION,
    r2_score            DOUBLE PRECISION,
    precision_score     DOUBLE PRECISION,
    recall_score        DOUBLE PRECISION,
    f1_score            DOUBLE PRECISION,
    training_rows       INTEGER NOT NULL,
    feature_names_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
    feature_importance  JSONB NOT NULL DEFAULT '{}'::jsonb,
    dataset_disclosure  TEXT NOT NULL,
    artifact_path       TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    trained_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_name, version, horizon_hours)
);

-- 9. predictions
CREATE TABLE IF NOT EXISTS predictions (
    id                      BIGSERIAL PRIMARY KEY,
    station_id              INTEGER NOT NULL REFERENCES monitoring_stations(id) ON DELETE CASCADE,
    model_id                INTEGER NOT NULL REFERENCES ml_models(id) ON DELETE RESTRICT,
    issued_at               TIMESTAMPTZ NOT NULL,
    target_time             TIMESTAMPTZ NOT NULL,
    horizon_hours           INTEGER NOT NULL CHECK (horizon_hours IN (6, 12, 24)),
    predicted_do            DOUBLE PRECISION NOT NULL CHECK (predicted_do BETWEEN 0 AND 20),
    lower_bound_do          DOUBLE PRECISION,
    upper_bound_do          DOUBLE PRECISION,
    hypoxia_probability     DOUBLE PRECISION CHECK (hypoxia_probability BETWEEN 0 AND 1),
    risk_level              VARCHAR(20) NOT NULL CHECK (risk_level IN ('NORMAL', 'WATCH', 'WARNING', 'CRITICAL')),
    actual_do               DOUBLE PRECISION CHECK (actual_do BETWEEN 0 AND 20),
    data_mode               VARCHAR(20) NOT NULL DEFAULT 'SIMULATED' CHECK (data_mode IN ('LIVE', 'MODELLED', 'HISTORICAL', 'SIMULATED')),
    explanation_json        JSONB DEFAULT '{}'::jsonb,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_predictions_station_target ON predictions (station_id, target_time DESC);

-- 10. simulation_runs
CREATE TABLE IF NOT EXISTS simulation_runs (
    id                  SERIAL PRIMARY KEY,
    run_uid             VARCHAR(64) UNIQUE NOT NULL,
    name                VARCHAR(160) NOT NULL,
    preset_key          VARCHAR(60),
    station_id          INTEGER REFERENCES monitoring_stations(id) ON DELETE SET NULL,
    description         TEXT,
    duration_hours      INTEGER NOT NULL DEFAULT 48 CHECK (duration_hours BETWEEN 6 AND 168),
    time_step_hours     DOUBLE PRECISION NOT NULL DEFAULT 0.5 CHECK (time_step_hours > 0),
    min_do_result       DOUBLE PRECISION,
    final_do_result     DOUBLE PRECISION,
    critical_crossing_h DOUBLE PRECISION,
    recovery_hours      DOUBLE PRECISION,
    affected_area_km2   DOUBLE PRECISION,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. simulation_parameters
CREATE TABLE IF NOT EXISTS simulation_parameters (
    id                  SERIAL PRIMARY KEY,
    simulation_run_id   INTEGER NOT NULL UNIQUE REFERENCES simulation_runs(id) ON DELETE CASCADE,
    temperature_c       DOUBLE PRECISION NOT NULL,
    algal_conc_ug_l     DOUBLE PRECISION NOT NULL,
    nutrient_index      DOUBLE PRECISION NOT NULL,
    salinity_psu        DOUBLE PRECISION NOT NULL,
    circulation_ms      DOUBLE PRECISION NOT NULL,
    wind_speed_ms       DOUBLE PRECISION NOT NULL,
    initial_do_mg_l     DOUBLE PRECISION NOT NULL,
    depth_m             DOUBLE PRECISION NOT NULL DEFAULT 4.0
);

-- 12. simulation_results
CREATE TABLE IF NOT EXISTS simulation_results (
    id                  BIGSERIAL PRIMARY KEY,
    simulation_run_id   INTEGER NOT NULL REFERENCES simulation_runs(id) ON DELETE CASCADE,
    step_hour           DOUBLE PRECISION NOT NULL,
    dissolved_oxygen    DOUBLE PRECISION NOT NULL,
    do_saturation       DOUBLE PRECISION NOT NULL,
    photosynthesis_rate DOUBLE PRECISION NOT NULL,
    respiration_rate    DOUBLE PRECISION NOT NULL,
    decomposition_rate  DOUBLE PRECISION NOT NULL,
    reaeration_rate     DOUBLE PRECISION NOT NULL,
    mixing_rate         DOUBLE PRECISION NOT NULL,
    risk_level          VARCHAR(20) NOT NULL CHECK (risk_level IN ('NORMAL', 'WATCH', 'WARNING', 'CRITICAL'))
);
CREATE INDEX IF NOT EXISTS idx_sim_results_run_hour ON simulation_results (simulation_run_id, step_hour);

-- 13. alerts
CREATE TABLE IF NOT EXISTS alerts (
    id                  SERIAL PRIMARY KEY,
    alert_uid           VARCHAR(80) UNIQUE NOT NULL,
    station_id          INTEGER NOT NULL REFERENCES monitoring_stations(id) ON DELETE CASCADE,
    source_id           INTEGER REFERENCES data_sources(id) ON DELETE SET NULL,
    alert_type          VARCHAR(40) NOT NULL CHECK (alert_type IN (
        'OXYGEN_DEPLETION', 'RAPID_DECLINE', 'ALGAL_BLOOM_RISK',
        'HIGH_TEMPERATURE', 'SENSOR_OFFLINE', 'STALE_DATA', 'PREDICTED_CROSSING'
    )),
    severity            VARCHAR(20) NOT NULL CHECK (severity IN ('WATCH', 'WARNING', 'CRITICAL', 'INFO')),
    status              VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED')),
    parameter_name      VARCHAR(60) NOT NULL,
    current_value       DOUBLE PRECISION,
    predicted_value     DOUBLE PRECISION,
    unit                VARCHAR(20),
    message             TEXT NOT NULL,
    suggested_action    TEXT NOT NULL,
    data_mode           VARCHAR(20) NOT NULL CHECK (data_mode IN ('LIVE', 'MODELLED', 'HISTORICAL', 'SIMULATED')),
    detected_at         TIMESTAMPTZ NOT NULL,
    acknowledged_at     TIMESTAMPTZ,
    resolved_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_alerts_status_severity ON alerts (status, severity, detected_at DESC);

-- ============================================================================
-- Analytical SQL Views
-- ============================================================================

CREATE OR REPLACE VIEW v_latest_station_readings AS
SELECT DISTINCT ON (r.station_id)
    s.id AS station_id,
    s.station_code,
    s.name AS station_name,
    s.locality,
    s.latitude,
    s.longitude,
    s.depth_m,
    r.recorded_at,
    r.data_mode,
    r.dissolved_oxygen,
    r.temperature_c,
    r.salinity_psu,
    r.ph,
    r.chlorophyll_ug_l,
    r.turbidity_ntu,
    r.current_speed_ms,
    r.current_dir_deg,
    r.wind_speed_ms,
    ds.name AS source_name,
    CASE
        WHEN r.dissolved_oxygen < 2.0 THEN 'CRITICAL'
        WHEN r.dissolved_oxygen < 3.0 THEN 'WARNING'
        WHEN r.dissolved_oxygen < 5.0 THEN 'WATCH'
        ELSE 'NORMAL'
    END AS hypoxia_status
FROM monitoring_stations s
JOIN environmental_readings r ON r.station_id = s.id AND r.is_forecast = FALSE
JOIN data_sources ds ON ds.id = r.source_id
ORDER BY r.station_id, r.recorded_at DESC;

CREATE OR REPLACE VIEW v_active_alert_summary AS
SELECT
    a.severity,
    COUNT(*) AS alert_count,
    MIN(a.detected_at) AS oldest_alert,
    MAX(a.detected_at) AS newest_alert
FROM alerts a
WHERE a.status IN ('ACTIVE', 'ACKNOWLEDGED')
GROUP BY a.severity;
