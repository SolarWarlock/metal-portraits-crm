"""Роутер ИИ-разбора переписок (/api/ai). Read-only: ничего не записывает в БД."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from backend.ai.parser import (
    AiConfigurationError,
    AiProviderError,
    parse_client_message,
)
from backend.schemas import AiParseRequest, AiParseResponse

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/parse", response_model=AiParseResponse)
def parse_message(payload: AiParseRequest) -> AiParseResponse:
    try:
        return parse_client_message(
            message=payload.message,
            channel=payload.channel,
        )
    except AiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from None
    except AiProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from None
