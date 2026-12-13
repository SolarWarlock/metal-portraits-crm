"""Заглушка роутера аналитики (/api/analytics). Бизнес-логика реализуется в Фазе 2 (@orders-analytics)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from backend.schemas import AnalyticsSummary

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/summary", response_model=AnalyticsSummary)
def get_analytics_summary():
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Analytics summary will be implemented in Phase 2",
    )
