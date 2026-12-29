"""ABYSS FastAPI Application Entrypoint with WebSocket telemetry stream."""

from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as api_router
from app.core.config import settings
from app.db.seed import seed_database
from app.db.session import Base, SessionLocal, engine
from app.services.ml_service import ml_service

logging.basicConfig(level=settings.log_level, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("abyss")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Initializing ABYSS database schema (%s)...", "SQLite" if settings.is_sqlite else "PostgreSQL")
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    ml_service.load()
    logger.info("ABYSS API ready — Gulf of Mannar Digital Twin active.")
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI-powered marine ecosystem digital twin API for monitoring dissolved oxygen, "
        "predicting hypoxic risk, and simulating environmental scenarios in the Gulf of Mannar. "
        "Developed by Team OrginW | SDG 14 – Life Below Water."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/")
def root():
    return {
        "project": "ABYSS",
        "tagline": "Predicting the ocean's next breath.",
        "team": "OrginW",
        "docs": "/docs",
        "api": "/api/v1/health",
    }


@app.websocket("/ws/telemetry")
async def ws_telemetry(websocket: WebSocket):
    """Lightweight WebSocket heartbeat broadcasting active station mode & timestamps."""
    await websocket.accept()
    try:
        while True:
            payload = {
                "type": "heartbeat",
                "server_time": datetime.now(timezone.utc).isoformat(),
                "data_mode": "SIMULATED",
                "notice": "Local Gulf of Mannar replay active (connect hardware or CMEMS for live DO).",
            }
            await websocket.send_text(json.dumps(payload))
            await asyncio.sleep(15)
    except WebSocketDisconnect:
        pass
