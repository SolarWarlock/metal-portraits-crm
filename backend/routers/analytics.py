"""Роутер аналитики (/api/analytics): сводка всех отчётов из db/analytics.sql."""

from __future__ import annotations

from fastapi import APIRouter

from backend.schemas import AnalyticsSummary
from backend.services import analytics as analytics_service

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/summary", response_model=AnalyticsSummary)
def get_analytics_summary() -> AnalyticsSummary:
    return analytics_service.get_analytics_summary()
