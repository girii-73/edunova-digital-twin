"""ABYSS backend configuration loaded from environment variables."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]
ML_ARTIFACTS_DIR = PROJECT_ROOT / "ml" / "artifacts"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_ROOT / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ABYSS Marine Ecosystem Digital Twin API"
    app_version: str = "1.0.0"
    app_env: str = "development"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
    log_level: str = "INFO"

    # Zero-setup local SQLite default; swap to PostgreSQL+PostGIS via DATABASE_URL
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'abyss.db').as_posix()}"

    # Optional external oceanographic providers
    enable_open_meteo: bool = True
    open_meteo_base_url: str = "https://api.open-meteo.com/v1/marine"
    copernicus_username: str = ""
    copernicus_password: str = ""
    nasa_earthdata_token: str = ""
    incois_erddap_base_url: str = ""
    noaa_erddap_base_url: str = ""

    # Hardware ingestion
    sensor_ingest_api_key: str = "abyss-demo-sensor-key"

    # Scheduling / staleness
    refresh_interval_seconds: int = 900
    stale_data_threshold_seconds: int = 3600

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


settings = Settings()
