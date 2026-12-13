"""Заглушка роутера ИИ-разбора (/api/ai). Бизнес-логика реализуется в Фазе 2 (@ai-parser)."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from backend.schemas import AiParseRequest, AiParseResponse

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/parse", response_model=AiParseResponse)
def parse_message(payload: AiParseRequest):
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="AI parser will be implemented in Phase 2",
    )
