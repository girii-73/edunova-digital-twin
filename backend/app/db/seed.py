"""Idempotent database seed script for Gulf of Mannar digital twin."""

from __future__ import annotations

import json
import math
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import ML_ARTIFACTS_DIR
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
from app.services.simulation_engine import PRESET_SCENARIOS, classify_do_risk, run_simulation


def seed_database(db: Session) -> dict[str, int]:
    """Populate all 13 tables idempotently with documented Gulf of Mannar records."""
    counts: dict[str, int] = {}

    # 1. Data Sources
    if db.scalars(select(DataSource)).first() is None:
        sources = [
            DataSource(
                code="ABYSS_SIM_LOCAL",
                name="ABYSS Gulf of Mannar Replay Engine",
                provider="Team OrginW (Local Simulation)",
                data_mode="SIMULATED",
                base_url=None,
                coverage_notes="High-resolution hourly demonstration replay anchored to Gulf of Mannar coordinates and 2019–2021 bloom dynamics.",
                parameters_json=["dissolved_oxygen", "temperature_c", "salinity_psu", "ph", "chlorophyll_ug_l", "turbidity_ntu", "current_speed_ms", "wind_speed_ms"],
                requires_auth=False,
                is_active=True,
                update_freq_sec=3600,
                attribution="Simulated dataset generated locally by ABYSS for offline demonstration. NOT live sensor data.",
            ),
            DataSource(
                code="OPEN_METEO_MARINE",
                name="Open-Meteo Marine API",
                provider="Open-Meteo",
                data_mode="MODELLED",
                base_url="https://api.open-meteo.com/v1/marine",
                coverage_notes="Global physical oceanography model (SST, waves, currents). Does NOT provide dissolved oxygen or chlorophyll.",
                parameters_json=["temperature_c", "wave_height_m", "current_speed_ms", "current_dir_deg"],
                requires_auth=False,
                is_active=True,
                update_freq_sec=3600,
                attribution="Weather & marine data by Open-Meteo.com (CC BY 4.0).",
            ),
            DataSource(
                code="COPERNICUS_CMEMS",
                name="Copernicus Marine Service (CMEMS)",
                provider="Mercator Ocean International",
                data_mode="MODELLED",
                base_url="https://marine.copernicus.eu/",
                coverage_notes="Global BGC analysis/forecast (0.25°) covering Gulf of Mannar. Requires CMEMS account.",
                parameters_json=["dissolved_oxygen", "chlorophyll_ug_l", "salinity_psu", "temperature_c"],
                requires_auth=True,
                is_active=False,
                update_freq_sec=86400,
                attribution="Copernicus Marine Service (CMEMS) — credentials required for automated fetch.",
            ),
            DataSource(
                code="NASA_OCEAN_COLOR",
                name="NASA Ocean Color (MODIS/VIIRS/PACE)",
                provider="NASA OBPG",
                data_mode="MODELLED",
                base_url="https://oceancolor.gsfc.nasa.gov/",
                coverage_notes="Satellite ocean color chlorophyll-a proxies (cloud-sensitive).",
                parameters_json=["chlorophyll_ug_l", "kd490"],
                requires_auth=True,
                is_active=False,
                update_freq_sec=86400,
                attribution="NASA Goddard Space Flight Center, Ocean Biology Processing Group.",
            ),
            DataSource(
                code="INCOIS_INDIA",
                name="INCOIS Ocean Data Portal",
                provider="Indian National Centre for Ocean Information Services",
                data_mode="LIVE",
                base_url="https://incois.gov.in/",
                coverage_notes="National ocean state forecasts & coral bleaching advisories for Indian coastal waters.",
                parameters_json=["temperature_c", "salinity_psu", "wave_height_m"],
                requires_auth=False,
                is_active=False,
                update_freq_sec=3600,
                attribution="INCOIS, Ministry of Earth Sciences, Government of India.",
            ),
            DataSource(
                code="HARDWARE_IOT",
                name="ABYSS Field Buoy / ESP32-Arduino Node",
                provider="Local Hardware Ingestion API",
                data_mode="LIVE",
                base_url="/api/v1/ingest/sensor",
                coverage_notes="JSON ingestion endpoint prepared for ESP32/Arduino DO, Temp, pH, Turbidity sensors.",
                parameters_json=["dissolved_oxygen", "temperature_c", "ph", "turbidity_ntu", "salinity_psu"],
                requires_auth=True,
                is_active=True,
                update_freq_sec=60,
                attribution="User-connected field sensor hardware via /api/v1/ingest/sensor.",
            ),
        ]
        db.add_all(sources)
        db.flush()
    sim_source = db.scalars(select(DataSource).where(DataSource.code == "ABYSS_SIM_LOCAL")).one()

    # 2. Geographical Regions (Gulf of Mannar Biosphere Reserve & Reef Groups)
    if db.scalars(select(GeographicalRegion)).first() is None:
        regions = [
            GeographicalRegion(
                code="GOM-MNP",
                name="Gulf of Mannar Marine National Park (Mandapam Group)",
                region_type="NATIONAL_PARK",
                description="Protected shallow coral island chain including Shingle, Kurusadai, Pullivasal, and Pumarichan islands — epicenter of the 2019 & 2021 Noctiluca blooms.",
                area_km2=560.0,
                is_protected=True,
                source_note="Illustrative approximate boundary for Gulf of Mannar Marine National Park core reef group.",
                boundary_wkt="POLYGON((79.10 9.18, 79.30 9.18, 79.30 9.29, 79.10 9.29, 79.10 9.18))",
                boundary_geojson={
                    "type": "Polygon",
                    "coordinates": [[[79.10, 9.18], [79.29, 9.18], [79.28, 9.27], [79.12, 9.27], [79.10, 9.18]]],
                },
            ),
            GeographicalRegion(
                code="GOM-KLK",
                name="Kilakarai Reef Group",
                region_type="REEF_GROUP",
                description="Coral reef and seagrass-dominated coastal shelf supporting reef fisheries and sea-cage aquaculture.",
                area_km2=310.0,
                is_protected=True,
                source_note="Illustrative boundary derived from Gulf of Mannar Biosphere Reserve zoning.",
                boundary_wkt="POLYGON((78.72 9.10, 79.05 9.10, 79.05 9.25, 78.72 9.25, 78.72 9.10))",
                boundary_geojson={
                    "type": "Polygon",
                    "coordinates": [[[78.72, 9.10], [79.05, 9.10], [79.05, 9.24], [78.74, 9.24], [78.72, 9.10]]],
                },
            ),
            GeographicalRegion(
                code="GOM-TUT",
                name="Thoothukudi Coastal & Pearl Bank Zone",
                region_type="COASTAL_ZONE",
                description="Southern Gulf of Mannar industrial/port coastal waters with Hare Island coral patches and strong upwelling shifts.",
                area_km2=480.0,
                is_protected=False,
                source_note="Illustrative coastal monitoring basin near Thoothukudi (Tuticorin).",
                boundary_wkt="POLYGON((78.12 8.68, 78.42 8.68, 78.42 8.92, 78.12 8.92, 78.12 8.68))",
                boundary_geojson={
                    "type": "Polygon",
                    "coordinates": [[[78.14, 8.68], [78.40, 8.68], [78.40, 8.90], [78.14, 8.90], [78.14, 8.68]]],
                },
            ),
        ]
        db.add_all(regions)
        db.flush()

    reg_mnp = db.scalars(select(GeographicalRegion).where(GeographicalRegion.code == "GOM-MNP")).one()
    reg_klk = db.scalars(select(GeographicalRegion).where(GeographicalRegion.code == "GOM-KLK")).one()
    reg_tut = db.scalars(select(GeographicalRegion).where(GeographicalRegion.code == "GOM-TUT")).one()

    # 3. Monitoring Stations (Real Gulf of Mannar coordinates!)
    if db.scalars(select(MonitoringStation)).first() is None:
        stations_spec = [
            ("GOM-MDP-01", "Mandapam North Reef", "Mandapam", reg_mnp.id, 9.268, 79.138, 4.2, "BUOY", "Primary coastal reef buoy adjacent to CMFRI Mandapam mariculture zone."),
            ("GOM-SNG-02", "Shingle Island Station", "Mandapam Group", reg_mnp.id, 9.242, 79.236, 3.5, "REEF_SENSOR", "Shallow Acropora reef monitoring node heavily impacted in Sept 2019 & Oct 2021."),
            ("GOM-KRS-03", "Kurusadai Island Buoy", "Pamban Group", reg_mnp.id, 9.247, 79.211, 4.8, "BUOY", "High-biodiversity lagoon station near seagrass meadows."),
            ("GOM-PMB-04", "Pamban Channel", "Pamban", reg_mnp.id, 9.281, 79.208, 6.4, "OFFSHORE_ARRAY", "High-flow tidal exchange strait linking Palk Bay and Gulf of Mannar."),
            ("GOM-RMW-05", "Rameswaram South", "Rameswaram", reg_mnp.id, 9.258, 79.318, 5.5, "COASTAL_STATION", "Eastern shelf station exposed to post-monsoon surface blooms."),
            ("GOM-KLK-06", "Kilakarai Lagoon", "Kilakarai", reg_klk.id, 9.205, 78.802, 4.0, "BUOY", "Protected reef lagoon node monitoring nutrient runoff and stratification."),
            ("GOM-VMB-07", "Hare Island (Vaan) Reef", "Thoothukudi", reg_tut.id, 8.774, 78.204, 5.2, "REEF_SENSOR", "Southern reef restoration monitoring station offshore from Thoothukudi."),
            ("GOM-TUT-08", "Thoothukudi Offshore", "Thoothukudi", reg_tut.id, 8.732, 78.288, 9.8, "OFFSHORE_ARRAY", "Deeper reference station tracking offshore mixing and background DO."),
        ]
        for code, name, loc, reg_id, lat, lon, depth, stype, desc in stations_spec:
            db.add(
                MonitoringStation(
                    station_code=code,
                    name=name,
                    locality=loc,
                    region_id=reg_id,
                    latitude=lat,
                    longitude=lon,
                    depth_m=depth,
                    station_type=stype,
                    status="ACTIVE",
                    description=desc,
                    installed_at=datetime(2024, 6, 1, tzinfo=timezone.utc),
                )
            )
        db.flush()

    stations = list(db.scalars(select(MonitoringStation).order_by(MonitoringStation.id)).all())

    # 4. Sensor Devices
    if db.scalars(select(SensorDevice)).first() is None:
        for st in stations:
            db.add(
                SensorDevice(
                    device_uid=f"NODE-{st.station_code}",
                    station_id=st.id,
                    hardware_type="SIMULATED-DO-MULTIPROBE (ESP32 Ready)",
                    sensor_params=["DO", "Temp", "Salinity", "pH", "Chl-a", "Turbidity"],
                    firmware_ver="v1.4.2-sim",
                    status="SIMULATED",
                    last_seen_at=datetime.now(timezone.utc),
                )
            )
        db.flush()

    # 5. Marine Species
    if db.scalars(select(MarineSpecies)).first() is None:
        species = [
            MarineSpecies(
                common_name="Staghorn Coral",
                scientific_name="Acropora formosa",
                category="CORAL",
                region_id=reg_mnp.id,
                min_do_tolerance=4.5,
                temp_range_c="25–30 °C",
                conservation_status="Near Threatened",
                ecological_role="Primary reef framework builder; suffered >70% localized mortality in Oct 2021 hypoxia.",
                reference_source="CMFRI / SDMRI Gulf of Mannar Reef Surveys (2019–2021)",
            ),
            MarineSpecies(
                common_name="Green Sea Sparkle (Bloom Dinoflagellate)",
                scientific_name="Noctiluca scintillans",
                category="BLOOM_ORGANISM",
                region_id=reg_mnp.id,
                min_do_tolerance=0.5,
                temp_range_c="27–33 °C",
                conservation_status="Not Applicable",
                ecological_role="Mixotrophic bloom organism driving severe nocturnal respiration, hypoxia & ammonia spikes.",
                reference_source="NASA Earth Observatory & CMFRI (2021)",
            ),
            MarineSpecies(
                common_name="Leaf Coral",
                scientific_name="Montipora digitata",
                category="CORAL",
                region_id=reg_mnp.id,
                min_do_tolerance=4.2,
                temp_range_c="25–30.5 °C",
                conservation_status="Least Concern",
                ecological_role="Shallow-water branching coral sensitive to mucus-smothering and low DO.",
                reference_source="SDMRI Gulf of Mannar Monitoring Report",
            ),
            MarineSpecies(
                common_name="Dugong (Sea Cow)",
                scientific_name="Dugong dugon",
                category="MAMMAL",
                region_id=reg_klk.id,
                min_do_tolerance=4.0,
                temp_range_c="24–31 °C",
                conservation_status="Vulnerable",
                ecological_role="Iconic seagrass grazer depending on healthy shallow meadows in Gulf of Mannar.",
                reference_source="Wildlife Institute of India — Gulf of Mannar Reserve",
            ),
            MarineSpecies(
                common_name="Tropical Seagrass",
                scientific_name="Thalassia hemprichii",
                category="SEAGRASS",
                region_id=reg_mnp.id,
                min_do_tolerance=3.0,
                temp_range_c="25–32 °C",
                conservation_status="Least Concern",
                ecological_role="Oxygenates shallow coastal sediments and nurseries for juvenile reef fish.",
                reference_source="NCSCM Seagrass Atlas of India",
            ),
            MarineSpecies(
                common_name="Indian Oil Sardine",
                scientific_name="Sardinella longiceps",
                category="FISH",
                region_id=reg_tut.id,
                min_do_tolerance=3.5,
                temp_range_c="25–30 °C",
                conservation_status="Least Concern",
                ecological_role="Keystone pelagic forage fish vital to Tamil Nadu artisanal fishers.",
                reference_source="CMFRI Annual Fishery Resource Assessment",
            ),
        ]
        db.add_all(species)

    # 6. Historical Ecological Incidents (Verified 2019–2021 Gulf of Mannar events)
    if db.scalars(select(EcologicalIncident)).first() is None:
        incidents = [
            EcologicalIncident(
                title="2019 Shingle Island Coral Mortality Event",
                region_id=reg_mnp.id,
                incident_type="ALGAL_BLOOM",
                severity="HIGH",
                start_date=date(2019, 9, 12),
                end_date=date(2019, 10, 4),
                min_observed_do=1.8,
                peak_temp_c=31.0,
                causative_organism="Noctiluca scintillans",
                affected_locations="Shingle Island, Mandapam Group",
                ecological_impact="Sudden severe bloom caused dissolved oxygen depletion (< 2 mg/L), mucus blanketing, and acute mortality in shallow Acropora and Montipora corals.",
                economic_impact="Disrupted reef-associated artisanal fisheries across Mandapam.",
                reference_url="https://www.thehindu.com/",
                data_mode="HISTORICAL",
            ),
            EcologicalIncident(
                title="2020 Recurring Post-Monsoon Bloom",
                region_id=reg_mnp.id,
                incident_type="HYPOXIA",
                severity="MODERATE",
                start_date=date(2020, 9, 20),
                end_date=date(2020, 10, 18),
                min_observed_do=2.3,
                peak_temp_c=30.6,
                causative_organism="Noctiluca scintillans",
                affected_locations="Mandapam, Kurusadai Island, Kilakarai",
                ecological_impact="Second consecutive annual bloom lowered dissolved oxygen and raised localized ammonia concentrations across sheltered reef pockets.",
                economic_impact="Stress and temporary suspension of nearshore fishing operations.",
                reference_url="https://pubmed.ncbi.nlm.nih.gov/",
                data_mode="HISTORICAL",
            ),
            EcologicalIncident(
                title="2021 Gulf of Mannar Mass Hypoxia & Fish Kill",
                region_id=reg_mnp.id,
                incident_type="FISH_KILL",
                severity="CRITICAL",
                start_date=date(2021, 10, 2),
                end_date=date(2021, 11, 29),
                min_observed_do=0.6,
                peak_temp_c=31.4,
                causative_organism="Noctiluca scintillans",
                affected_locations="Mandapam, Rameswaram, Shingle Island, Kilakarai",
                ecological_impact="Two-month widespread bloom pushed DO near zero in localized pockets with toxic free ammonia spikes, causing mass fish wash-ups and >70% mortality in fast-growing reef corals.",
                economic_impact="Severe fatalities in sea-cage mariculture and losses to coastal fishing communities.",
                reference_url="https://earthobservatory.nasa.gov/",
                data_mode="HISTORICAL",
            ),
        ]
        db.add_all(incidents)

    # 7. Environmental Readings (72h hourly simulated Gulf of Mannar replay per station)
    if db.scalars(select(EnvironmentalReading)).first() is None:
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        # Station environmental signatures showing realistic spatial gradients
        profiles = {
            "GOM-MDP-01": {"do": 3.4, "temp": 30.8, "chl": 24.5, "sal": 33.9, "curr": 0.16, "wind": 2.4},
            "GOM-SNG-02": {"do": 2.2, "temp": 31.3, "chl": 31.2, "sal": 33.7, "curr": 0.12, "wind": 2.1},
            "GOM-KRS-03": {"do": 4.4, "temp": 30.1, "chl": 14.8, "sal": 34.1, "curr": 0.24, "wind": 3.0},
            "GOM-PMB-04": {"do": 6.1, "temp": 29.0, "chl": 4.2, "sal": 34.5, "curr": 0.58, "wind": 4.9},
            "GOM-RMW-05": {"do": 4.9, "temp": 29.9, "chl": 11.4, "sal": 34.2, "curr": 0.29, "wind": 3.6},
            "GOM-KLK-06": {"do": 3.8, "temp": 30.5, "chl": 18.6, "sal": 33.8, "curr": 0.19, "wind": 2.8},
            "GOM-VMB-07": {"do": 5.6, "temp": 29.3, "chl": 6.1, "sal": 34.6, "curr": 0.42, "wind": 4.4},
            "GOM-TUT-08": {"do": 6.4, "temp": 28.7, "chl": 2.9, "sal": 34.8, "curr": 0.51, "wind": 5.3},
        }
        batch: list[EnvironmentalReading] = []
        for st in stations:
            pf = profiles.get(st.station_code, {"do": 5.2, "temp": 29.5, "chl": 8.0, "sal": 34.4, "curr": 0.35, "wind": 4.0})
            for h_offset in range(-72, 1):
                ts = now + timedelta(hours=h_offset)
                hour = ts.hour
                diurnal = math.sin(2 * math.pi * (hour - 8) / 24.0)
                tide = math.sin(2 * math.pi * h_offset / 12.42)
                # Gentle worsening trend at bloom-affected stations over last 36h
                bloom_ramp = max(0.0, (h_offset + 36) / 36.0) if pf["chl"] > 12.0 else 0.0
                do_val = max(0.8, min(8.2, pf["do"] + (1.0 - bloom_ramp) * 1.45 + 0.38 * diurnal + 0.14 * tide))
                temp_val = pf["temp"] + 0.45 * diurnal - 0.3 * (1.0 - bloom_ramp)
                chl_val = max(1.2, pf["chl"] * (0.55 + 0.45 * bloom_ramp) + 0.8 * max(0.0, diurnal))
                turb_val = round(1.8 + 0.36 * chl_val + 0.15 * pf["wind"], 2)
                ph_val = round(max(7.55, min(8.38, 8.12 - 0.045 * max(0.0, 5.8 - do_val) + 0.03 * diurnal)), 2)
                curr_val = round(max(0.04, pf["curr"] + 0.08 * tide), 3)
                wind_val = round(max(0.8, pf["wind"] + 0.7 * math.sin(2 * math.pi * h_offset / 28.0)), 2)

                batch.append(
                    EnvironmentalReading(
                        station_id=st.id,
                        source_id=sim_source.id,
                        recorded_at=ts,
                        depth_m=min(st.depth_m, 2.0),
                        data_mode="SIMULATED",
                        dissolved_oxygen=round(do_val, 2),
                        temperature_c=round(temp_val, 2),
                        salinity_psu=round(pf["sal"] + 0.1 * tide, 2),
                        ph=ph_val,
                        chlorophyll_ug_l=round(chl_val, 2),
                        turbidity_ntu=turb_val,
                        current_speed_ms=curr_val,
                        current_dir_deg=round((125.0 + 25.0 * tide) % 360.0, 1),
                        wind_speed_ms=wind_val,
                        wave_height_m=round(0.25 + 0.12 * wind_val, 2),
                        ammonia_mg_l=round(0.02 + max(0.0, (chl_val - 12.0) * 0.012), 3),
                        is_forecast=False,
                        quality_flag="VALID",
                    )
                )
        db.add_all(batch)
        db.flush()
        counts["readings"] = len(batch)

    # 8. ML Models registry (sync from ml/artifacts/model_metadata.json if present)
    meta_file = ML_ARTIFACTS_DIR / "model_metadata.json"
    if db.scalars(select(MLModel)).first() is None and meta_file.exists():
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        for h_str, h_data in meta["horizons"].items():
            horizon = int(h_str)
            for key, m_info in h_data["models"].items():
                reg = m_info["regression"]
                clf = m_info["classification"] or {}
                db.add(
                    MLModel(
                        model_name=m_info["model_name"],
                        algorithm=m_info["algorithm"],
                        version=meta["version"],
                        horizon_hours=horizon,
                        task_type="REGRESSION",
                        mae=reg["mae"],
                        rmse=reg["rmse"],
                        r2_score=reg["r2"],
                        precision_score=clf.get("precision"),
                        recall_score=clf.get("recall"),
                        f1_score=clf.get("f1"),
                        training_rows=meta["rows"]["train"],
                        feature_names_json=meta["features"],
                        feature_importance=h_data["feature_importance"] if key == "xgboost" else {},
                        dataset_disclosure=meta["dataset_disclosure"],
                        artifact_path=f"ml/artifacts/xgb_do_{horizon}h.joblib" if key == "xgboost" else None,
                        is_active=(key == "xgboost"),
                    )
                )
        db.flush()

    # 9. Initial Alerts (derived from latest seeded readings)
    if db.scalars(select(Alert)).first() is None:
        now = datetime.now(timezone.utc)
        initial_alerts = [
            ("GOM-SNG-02", "OXYGEN_DEPLETION", "CRITICAL", "dissolved_oxygen", 2.24, 1.52, "mg/L",
             "Simulated bloom decay at Shingle Island pushed oxygen down to 2.24 mg/L; 6h forecast crosses below 2.0 mg/L.",
             "Trigger immediate coral-reef monitoring inspection and issue precautionary mariculture advisory."),
            ("GOM-MDP-01", "ALGAL_BLOOM_RISK", "WARNING", "chlorophyll_ug_l", 24.5, 28.0, "µg/L",
             "Simulated chlorophyll-a surged to 24.5 µg/L near Mandapam North mariculture zone.",
             "Verify plankton species composition for Noctiluca scintillans and track nocturnal DO decline."),
            ("GOM-KLK-06", "PREDICTED_CROSSING", "WARNING", "dissolved_oxygen", 3.8, 2.75, "mg/L",
             "Model projects oxygen falling into Warning band (< 3.0 mg/L) at Kilakarai Lagoon within 12 hours.",
             "Increase monitoring frequency ahead of overnight low-wind stratification window."),
            ("GOM-SNG-02", "HIGH_TEMPERATURE", "WATCH", "temperature_c", 31.3, 31.6, "°C",
             "Surface water temperature reached 31.3 °C, lowering oxygen solubility and elevating reef stress.",
             "Cross-reference INCOIS coral bleaching watch and wind-driven mixing forecast."),
        ]
        for code, atype, sev, param, curr, pred, unit, msg, act in initial_alerts:
            st = db.scalars(select(MonitoringStation).where(MonitoringStation.station_code == code)).one()
            db.add(
                Alert(
                    alert_uid=f"SEED-{code}-{atype[:4]}-{uuid.uuid4().hex[:4].upper()}",
                    station_id=st.id,
                    source_id=sim_source.id,
                    alert_type=atype,
                    severity=sev,
                    status="ACTIVE",
                    parameter_name=param,
                    current_value=curr,
                    predicted_value=pred,
                    unit=unit,
                    message=msg,
                    suggested_action=act,
                    data_mode="SIMULATED",
                    detected_at=now - timedelta(minutes=25),
                )
            )
        db.flush()

    # 10. Saved preset simulation runs (so Data Explorer & Scenario Lab start with real DB rows)
    if db.scalars(select(SimulationRun)).first() is None:
        mandapam = db.scalars(select(MonitoringStation).where(MonitoringStation.station_code == "GOM-MDP-01")).one()
        for preset_key in ("normal", "severe_bloom", "recovery"):
            preset = PRESET_SCENARIOS[preset_key]
            sim_out = run_simulation(preset["params"])
            run = SimulationRun(
                run_uid=f"PRESET-{preset_key.upper()}",
                name=preset["name"],
                preset_key=preset_key,
                station_id=mandapam.id,
                description=preset["description"],
                duration_hours=preset["params"].duration_hours,
                time_step_hours=preset["params"].time_step_hours,
                min_do_result=sim_out["min_do_mg_l"],
                final_do_result=sim_out["final_do_mg_l"],
                critical_crossing_h=sim_out["critical_crossing_h"],
                recovery_hours=sim_out["recovery_hours"],
                affected_area_km2=sim_out["affected_area_km2"],
            )
            db.add(run)
            db.flush()
            p = preset["params"]
            db.add(
                SimulationParameter(
                    simulation_run_id=run.id,
                    temperature_c=p.temperature_c,
                    algal_conc_ug_l=p.algal_conc_ug_l,
                    nutrient_index=p.nutrient_index,
                    salinity_psu=p.salinity_psu,
                    circulation_ms=p.circulation_ms,
                    wind_speed_ms=p.wind_speed_ms,
                    initial_do_mg_l=p.initial_do_mg_l,
                    depth_m=p.depth_m,
                )
            )
            for pt in sim_out["series"]:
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

    # 11. Sample predictions logged to DB (with verified actuals on older timestamps for SQL query demos)
    if db.scalars(select(Prediction)).first() is None:
        xgb_models = {
            m.horizon_hours: m
            for m in db.scalars(select(MLModel).where(MLModel.is_active.is_(True))).all()
        }
        if xgb_models:
            now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
            for st in stations[:4]:
                latest = db.scalars(
                    select(EnvironmentalReading)
                    .where(EnvironmentalReading.station_id == st.id)
                    .order_by(EnvironmentalReading.recorded_at.desc())
                ).first()
                if not latest:
                    continue
                for h, mdl in xgb_models.items():
                    pred_val = max(0.7, round((latest.dissolved_oxygen or 5.0) - (0.35 if (latest.chlorophyll_ug_l or 0) > 15 else -0.05) * (h / 12.0), 2))
                    db.add(
                        Prediction(
                            station_id=st.id,
                            model_id=mdl.id,
                            issued_at=now - timedelta(hours=h),
                            target_time=now,
                            horizon_hours=h,
                            predicted_do=pred_val,
                            lower_bound_do=round(max(0.2, pred_val - 0.35), 2),
                            upper_bound_do=round(min(9.5, pred_val + 0.35), 2),
                            hypoxia_probability=round(0.82 if pred_val < 3.0 else 0.14, 2),
                            risk_level=classify_do_risk(pred_val),
                            actual_do=latest.dissolved_oxygen,
                            data_mode="SIMULATED",
                            explanation_json={"note": "Seeded verification record comparing issued forecast to simulated observation."},
                        )
                    )

    db.commit()
    return counts
