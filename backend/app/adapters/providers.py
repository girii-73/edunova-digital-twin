"""Modular oceanographic data adapter architecture.

Each external data provider implements a standard interface so providers can be
swapped or extended independently without changing API consumers.

HONESTY & TRANSPARENCY CONTRACT:
- Open-Meteo Marine API is free and requires NO API key. It provides physical
  oceanography only: sea_surface_temperature, wave_height, ocean_current_velocity,
  ocean_current_direction. It does NOT provide dissolved oxygen, salinity, pH, or chlorophyll.
- Copernicus Marine (CMEMS), NASA Ocean Color, INCOIS, and NOAA adapters document
  their real endpoints and credential requirements. When credentials are missing or
  unreachable, they report status='UNAVAILABLE_NO_AUTH' or 'OFFLINE' cleanly and
  never fabricate live measurements.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger("abyss.adapters")


@dataclass
class AdapterStatus:
    code: str
    name: str
    provider: str
    data_mode: str
    status: str  # CONNECTED | UNAVAILABLE_NO_AUTH | OFFLINE | ACTIVE_LOCAL | DISABLED
    parameters: list[str]
    requires_auth: bool
    last_checked: str
    coverage_notes: str
    message: str
    endpoint_url: str | None = None
    sample_values: dict[str, Any] = field(default_factory=dict)


class BaseOceanAdapter:
    code: str = ""
    name: str = ""
    provider: str = ""
    data_mode: str = "MODELLED"
    parameters: list[str] = []
    requires_auth: bool = False
    endpoint_url: str | None = None
    coverage_notes: str = ""

    async def fetch_station_snapshot(self, lat: float, lon: float) -> dict[str, Any] | None:
        return None

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        raise NotImplementedError


class OpenMeteoMarineAdapter(BaseOceanAdapter):
    """Real HTTP adapter for Open-Meteo Marine API (no API key required)."""

    code = "OPEN_METEO_MARINE"
    name = "Open-Meteo Marine API"
    provider = "Open-Meteo"
    data_mode = "MODELLED"
    parameters = [
        "sea_surface_temperature (°C)",
        "wave_height (m)",
        "ocean_current_velocity (m/s)",
        "ocean_current_direction (°)",
    ]
    requires_auth = False
    endpoint_url = "https://api.open-meteo.com/v1/marine"
    coverage_notes = (
        "Global physical oceanography model (Gulf of Mannar covered). "
        "Does NOT provide dissolved oxygen, salinity, pH, or chlorophyll-a."
    )

    async def fetch_station_snapshot(self, lat: float, lon: float) -> dict[str, Any] | None:
        if not settings.enable_open_meteo:
            return None
        params = {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "current": "wave_height,ocean_current_velocity,ocean_current_direction",
            "hourly": "sea_surface_temperature,wave_height,ocean_current_velocity,ocean_current_direction",
            "forecast_days": 1,
            "timezone": "UTC",
        }
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(settings.open_meteo_base_url, params=params)
                resp.raise_for_status()
                payload = resp.json()
        except Exception as exc:
            logger.warning("Open-Meteo request failed for (%.3f, %.3f): %s", lat, lon, exc)
            return None

        current = payload.get("current") or {}
        hourly = payload.get("hourly") or {}
        sst_list = hourly.get("sea_surface_temperature") or []
        sst_val = next((v for v in sst_list if v is not None), None)
        curr_kmh = current.get("ocean_current_velocity")
        curr_ms = round(curr_kmh / 3.6, 3) if isinstance(curr_kmh, (int, float)) else None

        return {
            "provider": self.code,
            "data_mode": "MODELLED",
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "temperature_c": round(float(sst_val), 2) if sst_val is not None else None,
            "wave_height_m": round(float(current["wave_height"]), 2) if current.get("wave_height") is not None else None,
            "current_speed_ms": curr_ms,
            "current_dir_deg": round(float(current["ocean_current_direction"]), 1)
            if current.get("ocean_current_direction") is not None
            else None,
            "note": "Modelled physical fields from Open-Meteo Marine. Biogeochemical fields (DO, Chl-a, pH) are NOT supplied by Open-Meteo.",
        }

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        now = datetime.now(timezone.utc).isoformat()
        if not settings.enable_open_meteo:
            return AdapterStatus(
                code=self.code,
                name=self.name,
                provider=self.provider,
                data_mode=self.data_mode,
                status="DISABLED",
                parameters=self.parameters,
                requires_auth=False,
                last_checked=now,
                coverage_notes=self.coverage_notes,
                message="Disabled via ENABLE_OPEN_METEO=false.",
                endpoint_url=self.endpoint_url,
            )
        snap = await self.fetch_station_snapshot(lat, lon)
        if snap:
            return AdapterStatus(
                code=self.code,
                name=self.name,
                provider=self.provider,
                data_mode=self.data_mode,
                status="CONNECTED",
                parameters=self.parameters,
                requires_auth=False,
                last_checked=now,
                coverage_notes=self.coverage_notes,
                message="Live modelled physical oceanography reachable for Gulf of Mannar (no API key required).",
                endpoint_url=self.endpoint_url,
                sample_values=snap,
            )
        return AdapterStatus(
            code=self.code,
            name=self.name,
            provider=self.provider,
            data_mode=self.data_mode,
            status="OFFLINE",
            parameters=self.parameters,
            requires_auth=False,
            last_checked=now,
            coverage_notes=self.coverage_notes,
            message="Unreachable (offline or network restricted). Falling back cleanly to local Gulf of Mannar dataset.",
            endpoint_url=self.endpoint_url,
        )


class CopernicusMarineAdapter(BaseOceanAdapter):
    code = "COPERNICUS_CMEMS"
    name = "Copernicus Marine Service (CMEMS)"
    provider = "Mercator Ocean International"
    data_mode = "MODELLED"
    parameters = ["dissolved_oxygen (mmol/m³ → mg/L)", "chlorophyll_a (mg/m³)", "salinity (PSU)", "temperature (°C)"]
    requires_auth = True
    endpoint_url = "https://marine.copernicus.eu/"
    coverage_notes = "Global BGC forecast (GLOBAL_ANALYSISFORECAST_BGC_001_028) at 0.25° resolution covering Gulf of Mannar."

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        has_creds = bool(settings.copernicus_username and settings.copernicus_password)
        return AdapterStatus(
            code=self.code,
            name=self.name,
            provider=self.provider,
            data_mode=self.data_mode,
            status="CONFIGURED_TOOLBOX_REQUIRED" if has_creds else "UNAVAILABLE_NO_AUTH",
            parameters=self.parameters,
            requires_auth=True,
            last_checked=datetime.now(timezone.utc).isoformat(),
            coverage_notes=self.coverage_notes,
            message=(
                "Credentials detected; install `copernicusmarine` CLI/SDK to schedule NetCDF subsetting."
                if has_creds
                else "Requires free CMEMS account credentials (COPERNICUS_USERNAME / COPERNICUS_PASSWORD)."
            ),
            endpoint_url=self.endpoint_url,
        )


class NASAOceanColorAdapter(BaseOceanAdapter):
    code = "NASA_OCEAN_COLOR"
    name = "NASA Ocean Color (MODIS / VIIRS / PACE)"
    provider = "NASA OBPG"
    data_mode = "MODELLED"
    parameters = ["chlorophyll_a (µg/L)", "particulate_organic_carbon", "diffuse_attenuation_Kd490"]
    requires_auth = True
    endpoint_url = "https://oceancolor.gsfc.nasa.gov/"
    coverage_notes = "Satellite ocean color proxies for algal blooms (cloud-sensitive). Does NOT directly measure subsurface DO."

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        has_token = bool(settings.nasa_earthdata_token)
        return AdapterStatus(
            code=self.code,
            name=self.name,
            provider=self.provider,
            data_mode=self.data_mode,
            status="CONFIGURED_PENDING_SYNC" if has_token else "UNAVAILABLE_NO_AUTH",
            parameters=self.parameters,
            requires_auth=True,
            last_checked=datetime.now(timezone.utc).isoformat(),
            coverage_notes=self.coverage_notes,
            message=(
                "NASA Earthdata token configured."
                if has_token
                else "Requires NASA Earthdata bearer token (NASA_EARTHDATA_TOKEN) for automated L2/L3 subsetting."
            ),
            endpoint_url=self.endpoint_url,
        )


class INCOISAdapter(BaseOceanAdapter):
    code = "INCOIS_INDIA"
    name = "INCOIS ERDDAP / Live Access Server"
    provider = "Indian National Centre for Ocean Information Services"
    data_mode = "LIVE"
    parameters = ["regional_buoy_sst", "salinity", "wave_state", "coral_bleaching_advisory"]
    requires_auth = False
    endpoint_url = "https://incois.gov.in/"
    coverage_notes = "Primary national agency for Indian coastal waters including Gulf of Mannar advisories."

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        return AdapterStatus(
            code=self.code,
            name=self.name,
            provider=self.provider,
            data_mode=self.data_mode,
            status="PORTAL_MANUAL_INTEGRATION" if not settings.incois_erddap_base_url else "CONFIGURED",
            parameters=self.parameters,
            requires_auth=False,
            last_checked=datetime.now(timezone.utc).isoformat(),
            coverage_notes=self.coverage_notes,
            message=(
                "No public unauthenticated Gulf of Mannar real-time DO REST endpoint verified; "
                "configure INCOIS_ERDDAP_BASE_URL when institutional access is enabled."
            ),
            endpoint_url=settings.incois_erddap_base_url or self.endpoint_url,
        )


class NOAAWorldOceanAtlasAdapter(BaseOceanAdapter):
    code = "NOAA_NCEI_WOA"
    name = "NOAA NCEI World Ocean Atlas"
    provider = "NOAA"
    data_mode = "HISTORICAL"
    parameters = ["climatological_dissolved_oxygen", "temperature_climatology", "salinity_climatology"]
    requires_auth = False
    endpoint_url = "https://www.noaa.gov/"
    coverage_notes = "Multi-decadal gridded climatology profiles useful as baseline reference (not real-time coastal events)."

    async def check_status(self, lat: float = 9.25, lon: float = 79.21) -> AdapterStatus:
        return AdapterStatus(
            code=self.code,
            name=self.name,
            provider=self.provider,
            data_mode=self.data_mode,
            status="REFERENCE_ARCHIVE",
            parameters=self.parameters,
            requires_auth=False,
            last_checked=datetime.now(timezone.utc).isoformat(),
            coverage_notes=self.coverage_notes,
            message="Climatological reference source documented; local Gulf of Mannar seasonal baselines seeded for offline replay.",
            endpoint_url=settings.noaa_erddap_base_url or self.endpoint_url,
        )


ALL_ADAPTERS: list[BaseOceanAdapter] = [
    OpenMeteoMarineAdapter(),
    CopernicusMarineAdapter(),
    NASAOceanColorAdapter(),
    INCOISAdapter(),
    NOAAWorldOceanAtlasAdapter(),
]


async def get_all_adapter_statuses() -> list[dict[str, Any]]:
    results = []
    for adapter in ALL_ADAPTERS:
        st = await adapter.check_status()
        results.append(st.__dict__)
    return results
