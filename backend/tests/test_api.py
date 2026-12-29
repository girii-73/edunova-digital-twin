"""Automated tests for ABYSS API, Simulation Engine, and Database persistence."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app.main import app
from app.services.simulation_engine import PRESET_SCENARIOS, run_simulation


def test_simulation_presets_physics():
    normal = run_simulation(PRESET_SCENARIOS["normal"]["params"])
    bloom = run_simulation(PRESET_SCENARIOS["severe_bloom"]["params"])
    recovery = run_simulation(PRESET_SCENARIOS["recovery"]["params"])

    assert normal["min_do_mg_l"] >= 4.5, "Normal scenario should stay well-oxygenated"
    assert bloom["min_do_mg_l"] < 2.0, "Severe algal bloom should induce critical hypoxia"
    assert bloom["critical_crossing_h"] is not None
    assert recovery["final_do_mg_l"] > recovery["parameters"]["initial_do_mg_l"]


def test_api_endpoints():
    with TestClient(app) as client:
        h = client.get("/api/v1/health")
        assert h.status_code == 200
        assert h.json()["stations"] == 8

        ov = client.get("/api/v1/overview")
        assert ov.status_code == 200
        assert ov.json()["primary_data_mode"] == "SIMULATED"

        stations = client.get("/api/v1/stations")
        assert stations.status_code == 200
        st_id = stations.json()[0]["id"]

        tl = client.get(f"/api/v1/stations/{st_id}/timeline")
        assert tl.status_code == 200
        assert len(tl.json()["timeline"]) >= 25

        sim = client.post(
            "/api/v1/simulations/run",
            json={
                "name": "Pytest Bloom Run",
                "temperature_c": 31.4,
                "algal_conc_ug_l": 34.0,
                "nutrient_index": 0.85,
                "salinity_psu": 33.8,
                "circulation_ms": 0.12,
                "wind_speed_ms": 1.8,
                "initial_do_mg_l": 4.9,
                "depth_m": 4.0,
                "duration_hours": 48,
                "save": False,
            },
        )
        assert sim.status_code == 200
        assert sim.json()["min_do_mg_l"] < 3.0

        alerts = client.get("/api/v1/alerts")
        assert alerts.status_code == 200
        assert len(alerts.json()) >= 1
