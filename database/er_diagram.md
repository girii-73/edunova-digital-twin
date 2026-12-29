# ABYSS Entity-Relationship Diagram

Generated for Team **OrginW** — PostgreSQL + PostGIS (with full SQLAlchemy SQLite parity for zero-setup local runs).

```mermaid
erDiagram
    geographical_regions ||--o{ monitoring_stations : contains
    geographical_regions ||--o{ marine_species : hosts
    geographical_regions ||--o{ ecological_incidents : records

    monitoring_stations ||--o{ sensor_devices : mounts
    monitoring_stations ||--o{ environmental_readings : measures
    monitoring_stations ||--o{ predictions : forecasts
    monitoring_stations ||--o{ alerts : triggers
    monitoring_stations ||--o{ simulation_runs : baselines

    sensor_devices ||--o{ environmental_readings : reports
    data_sources ||--o{ environmental_readings : attributes
    data_sources ||--o{ alerts : informs

    ml_models ||--o{ predictions : generates

    simulation_runs ||--|| simulation_parameters : configures
    simulation_runs ||--o{ simulation_results : outputs
```

## Table Summary (13 Core Normalized Tables)

| # | Table | Purpose | Key Constraints / Indexes |
|---|---|---|---|
| 1 | `data_sources` | Provenance registry (Open-Meteo, CMEMS, INCOIS, NASA, Hardware, Local Sim) | `UNIQUE(code)`, `CHECK(data_mode)` |
| 2 | `geographical_regions` | Gulf of Mannar protected areas & reef groups | PostGIS `GIST(geom)`, `area_km2 > 0` |
| 3 | `monitoring_stations` | 8 Gulf of Mannar stations with exact coordinates | PostGIS `GIST(geom)`, FK `region_id` |
| 4 | `sensor_devices` | Hardware (ESP32/Arduino) & virtual sensor nodes | `UNIQUE(device_uid)`, FK `station_id` |
| 5 | `environmental_readings` | Time-series water quality & physical observations | Composite `(station_id, recorded_at DESC)`, partial DO index |
| 6 | `marine_species` | Reef corals, fish, seagrass & *Noctiluca scintillans* tolerance data | `UNIQUE(scientific_name)`, FK `region_id` |
| 7 | `ecological_incidents` | Verified 2019–2021 Gulf of Mannar HAB/hypoxia incident archive | `CHECK(severity)`, `CHECK(incident_type)` |
| 8 | `ml_models` | Trained regression & classification model registry + metrics | `UNIQUE(model_name, version, horizon_hours)` |
| 9 | `predictions` | 6h/12h/24h forecasts, uncertainty intervals & actuals | `(station_id, target_time DESC)`, FK `model_id` |
| 10 | `simulation_runs` | Saved Scenario Lab mass-balance simulation runs | `UNIQUE(run_uid)` |
| 11 | `simulation_parameters` | 1:1 input parameters for each simulation run | `UNIQUE(simulation_run_id)` |
| 12 | `simulation_results` | Hourly/sub-hourly ODE state trajectory & flux terms | `(simulation_run_id, step_hour)` |
| 13 | `alerts` | Early warning events, severity, acknowledge/resolve lifecycle | `(status, severity, detected_at DESC)` |

## Analytical Views
- `v_latest_station_readings` — Latest non-forecast environmental reading per station with computed hypoxia status (`NORMAL`, `WATCH`, `WARNING`, `CRITICAL`).
- `v_active_alert_summary` — Active and acknowledged alert counts grouped by severity.
