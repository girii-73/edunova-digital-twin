# ABYSS

> **Predicting the ocean's next breath.**  
> AI-powered marine ecosystem digital twin for the **Gulf of Mannar, Tamil Nadu, India**  
> **Developed by Team OrginW** · **SDG 14 – Life Below Water**

---

## Overview

Inspired by recurring harmful algal blooms (*Noctiluca scintillans*) in the Gulf of Mannar during **2019, 2020, and 2021**—which drove severe dissolved oxygen depletion (`< 2 mg/L`), branching coral mortality, and mariculture fish kills—**ABYSS** demonstrates meaningful integration across three domains:

1. **SDG 14 – Life Below Water**: Interactive 3D & geospatial digital twin, early warning system, and ecological incident archive.
2. **Machine Learning**: Reproducible, leak-free chronological pipeline (`ml/train_models.py`) comparing **Persistence Baseline**, **Ridge Linear Regression**, **Random Forest**, and **XGBoost** across `+6h`, `+12h`, and `+24h` horizons.
3. **Database Management Systems**: 13 normalized relational tables with PostgreSQL + PostGIS schema ([schema.sql](database/schema.sql)), ER diagram ([er_diagram.md](database/er_diagram.md)), analytical SQL views & queries ([queries.sql](database/queries.sql)), and zero-setup SQLAlchemy SQLite parity for local demos.

---

## System Architecture

```mermaid
flowchart LR
    UI["React + TS + Vite\n(R3F 3D Twin, MapLibre, Recharts)"] -->|REST / WebSocket| API["FastAPI Backend\n(SQLAlchemy, Pydantic)"]
    API --> DB[("PostgreSQL + PostGIS\n(SQLite locally)")]
    API --> SIM["ODE Mass-Balance\nSimulation Engine (RK4)"]
    API --> ML["XGBoost Forecaster\n(+6h / +12h / +24h)"]
    API --> ADP["Modular Data Adapters\n(Open-Meteo, CMEMS, INCOIS, IoT)"]
```

---

## Quick Start (Local — Zero API Keys Required)

### 1. Backend & Machine Learning

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
cd ..
.\backend\.venv\Scripts\python ml\train_models.py
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cd ..
backend/.venv/bin/python ml/train_models.py
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. No login required.

### 3. Docker Compose (PostgreSQL + PostGIS Production Stack)

```bash
cp .env.example .env
docker compose up --build
```

---

## Data Source Honesty & Transparency

Every screen visibly displays its active data mode: `LIVE`, `MODELLED`, `HISTORICAL`, or `SIMULATED`.

| Provider | Coverage & Parameters | Auth Required | Status |
|---|---|---|---|
| **Open-Meteo Marine API** | SST, wave height, ocean currents (**NOT** dissolved oxygen) | None | Live adapter implemented |
| **Copernicus Marine (CMEMS)** | Global BGC dissolved oxygen & chlorophyll-a (`0.25°`) | Free account | Adapter stub & credentials documented |
| **NASA Ocean Color** | MODIS/VIIRS/PACE chlorophyll-a satellite proxies | Earthdata token | Adapter stub & credentials documented |
| **INCOIS** | Indian coastal advisories & regional buoy portal | Portal access | Documented; manual ERDDAP override |
| **NOAA NCEI World Ocean Atlas** | Climatological dissolved oxygen baselines | None | Reference archive documented |
| **ESP32 / Arduino IoT API** | `POST /api/v1/ingest/sensor` (DO, Temp, pH, Turbidity) | `X-API-Key` | Implemented & ready for hardware |
| **ABYSS Local Replay** | Gulf of Mannar 8-station hourly replay (2019–2021 inspired) | None | Active offline default (`SIMULATED`) |

> **Important:** Real-time Gulf of Mannar dissolved oxygen sensor feeds are unavailable without institutional access or connected hardware. ABYSS **never** labels simulated data as live measurements and **never** substitutes measurements from unrelated geographic locations.

---

## Machine Learning Transparency

- **Synthetic Training Data Disclosure:** `ml/train_models.py` generates a physically motivated **synthetic** hourly Gulf of Mannar dataset (`ml/data/gulf_of_mannar_synthetic_hourly.csv`). Reported metrics reflect held-out chronological synthetic test performance and do **not** claim real-world sensor accuracy.
- **Zero Data Leakage:** All lagged/rolling features use strictly past-to-present values grouped per station, with a chronological `70% / 15% / 15%` split by UTC timestamp.
- **Metrics Reported:** Regression (`MAE`, `RMSE`, `R²`) and Hypoxia Classification (`DO < 3.0 mg/L`: `Precision`, `Recall`, `F1-score`).

---

## Scenario Lab — Oxygen Mass-Balance Model

Independent from the ML pipeline, the Scenario Lab integrates a 4th-order Runge–Kutta (RK4) mass-balance ODE:

```
dDO/dt = P(t) - R_bio - R_decomp + K_a * (DO_sat(T, S) - DO) + K_mix * (DO_bg - DO)
```

Includes Benson–Krause (1984) DO saturation, Q10 temperature-scaled respiration & organic bloom decay, diurnal photosynthesis with self-shading, wind-driven atmospheric gas exchange, and lateral water mixing.

---

## Hackathon Demo Mode (90 Seconds, Offline-Ready)

Click **Start Demo** in the top navigation bar for an automated 8-step walkthrough covering:
1. Normal Marine Conditions
2. Post-Monsoon Algal Bloom
3. Declining Dissolved Oxygen (Underwater Optical View)
4. Predicted Threshold Crossing
5. Simulated Hypoxic Zone Expansion (Map View)
6. Early Warning Generation
7. Recovery Intervention Simulation
8. Baseline vs Modified Comparison

---

## Credits

**ABYSS** — *Predicting the ocean's next breath.*  
**Developed by Team OrginW** · SDG 14 – Life Below Water
