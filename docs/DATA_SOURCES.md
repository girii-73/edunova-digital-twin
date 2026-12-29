# ABYSS — Data Sources & API Evaluation

**Team:** OrginW | **Geographic Focus:** Gulf of Mannar, Tamil Nadu, India (`8.35°N–9.42°N, 78.13°E–79.50°E`)

| Provider | URL | Auth | DO Available? | Temporal / Spatial Resolution | Integration Status |
|---|---|---|---|---|---|
| **Open-Meteo Marine API** | `https://api.open-meteo.com/v1/marine` | None (free ≤10k/day) | **No** (SST, waves, currents only) | Hourly · Global grid | **Implemented & Live** (`MODELLED`) |
| **Copernicus Marine (CMEMS)** | `https://marine.copernicus.eu/` | Free account required | **Yes** (`GLOBAL_ANALYSISFORECAST_BGC_001_028`) | Daily/Monthly · `0.25°` | Adapter ready; requires credentials |
| **NASA Ocean Color** | `https://oceancolor.gsfc.nasa.gov/` | Earthdata token | **No** (Chlorophyll-a / Kd490 proxies) | Daily/8-day · 4 km / 1 km | Adapter ready; requires token |
| **INCOIS** | `https://incois.gov.in/` | Portal / ERDDAP access | Regional buoys / ROMS | Regional coastal | Documented; override via `INCOIS_ERDDAP_BASE_URL` |
| **NOAA NCEI WOA** | `https://www.noaa.gov/` | None | Climatology only (not real-time) | Seasonal/Annual | Reference baseline documented |
| **Hardware IoT (ESP32/Arduino)** | `POST /api/v1/ingest/sensor` | `X-API-Key` | **Yes** (sensor dependent) | Real-time JSON | **Implemented** (`LIVE`) |
| **ABYSS Local Replay** | Built-in SQLite/PostGIS seed | None | Yes (synthetic replay) | Hourly · 8 Gulf stations | **Active offline default** (`SIMULATED`) |

## Honesty Guarantee
- Simulated values are **never** labeled `LIVE`.
- Measurements from other oceans/cities are **never** relabeled as Gulf of Mannar observations.
- Missing API keys or offline internet trigger clean fallback to local Gulf of Mannar replay with visible `SIMULATED` badges.
