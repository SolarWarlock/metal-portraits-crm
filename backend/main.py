"""Точка входа FastAPI приложения Mini-CRM металлических портретов."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import get_settings
from backend.db import apply_views_if_exists, check_db_health, close_pool, init_pool
from backend.routers import ai, analytics, orders
from backend.schemas import HealthResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_pool()
    apply_views_if_exists()
    yield
    close_pool()


settings = get_settings()

app = FastAPI(
    title="Metal Portraits Mini-CRM API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse, tags=["health"])
def healthcheck():
    if check_db_health():
        return HealthResponse(status="ok", db="connected")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content=HealthResponse(status="error", db="disconnected").model_dump(),
    )


app.include_router(orders.router)
app.include_router(analytics.router)
app.include_router(ai.router)
