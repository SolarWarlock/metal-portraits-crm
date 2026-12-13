"""Парсер клиентских сообщений на базе Groq API (OpenAI-compatible Chat Completions)."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Iterable
from typing import Any

import httpx
from pydantic import ValidationError

from backend.ai.prompts import (
    build_groq_system_prompt,
    build_user_prompt,
    detect_prompt_injection_warnings,
    has_injection_warning,
)
from backend.config import Settings, get_settings
from backend.db import get_connection
from backend.schemas import (
    AiLlmOutput,
    AiParseResponse,
    ExistingOrderSnapshot,
    OrderChannel,
)

logger = logging.getLogger(__name__)

_CODE_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)
_SIZE_NORMALIZE_RE = re.compile(
    r"^\s*(\d+(?:[.,]\d+)?)\s*(?:[xхХ×*]|на)\s*(\d+(?:[.,]\d+)?)\s*(?:см)?\s*$",
    re.IGNORECASE,
)


class AiParserError(Exception):
    """Базовая ошибка модуля ИИ-разбора."""


class AiConfigurationError(AiParserError):
    """Ошибка конфигурации провайдера (например, не задан API-ключ)."""


class AiProviderError(AiParserError):
    """Ошибка взаимодействия с LLM-провайдером или невалидный ответ модели."""


def _sanitize_error_message(message: str, secrets: Iterable[str | None]) -> str:
    """Удаляет секреты (API-ключи) из текста исключения перед логированием или возвратом."""
    sanitized = message
    for secret in secrets:
        if secret and secret.strip():
            sanitized = sanitized.replace(secret, "[REDACTED]")
    return sanitized


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Извлекает JSON-объект из ответа LLM (в том числе обёрнутого в markdown-блок)."""
    text = raw_text.strip()
    if not text:
        raise AiProviderError("LLM returned an empty response.")

    fence_match = _CODE_FENCE_RE.search(text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end == -1 or end <= start:
            raise AiProviderError("LLM response does not contain valid JSON.") from None
        try:
            parsed = json.loads(text[start : end + 1])
        except json.JSONDecodeError as exc:
            raise AiProviderError(f"Failed to decode JSON from LLM response: {exc.msg}") from None

    if not isinstance(parsed, dict):
        raise AiProviderError("LLM JSON response must be an object.")
    return parsed


def _coerce_llm_dict(data: dict[str, Any]) -> dict[str, Any]:
    """Приводит явные JSON null у контейнерных/булевых полей к их значениям по умолчанию.

    Не добавляет и не выдумывает бизнес-данные: помогает стабильно валидировать ответы
    OpenAI-compatible моделей, которые часто возвращают `"client": null` или `"items": null`.
    """
    coerced = dict(data)
    if coerced.get("client") is None:
        coerced["client"] = {}
    for list_field in ("items", "missing_info", "questions_for_client", "warnings"):
        if coerced.get(list_field) is None:
            coerced[list_field] = []

    if isinstance(coerced.get("items"), list):
        normalized_items: list[Any] = []
        for item in coerced["items"]:
            if isinstance(item, dict):
                updated_item = dict(item)
                for flag_field in ("has_pets", "has_frame", "is_gift"):
                    if updated_item.get(flag_field) is None:
                        updated_item[flag_field] = False
                item = updated_item
            normalized_items.append(item)
        coerced["items"] = normalized_items

    return coerced


def _normalize_size(size: str | None) -> str | None:
    """Нормализует запись размера вида '30х40', '20 × 30', '30 на 40' -> '30x40'."""
    if size is None:
        return None
    cleaned = size.strip()
    if not cleaned:
        return None
    match = _SIZE_NORMALIZE_RE.match(cleaned)
    if match:
        return f"{match.group(1)}x{match.group(2)}"
    return cleaned


_CHANNEL_HANDLE_NOISE = frozenset(
    {
        "telegram",
        "whatsapp",
        "vk",
        "сайт",
        "site",
        "tg",
        "телеграм",
        "вк",
        "ватсап",
        "вотсап",
    }
)


def _sanitize_contact_handle(handle: str | None) -> str | None:
    """Очищает contact_handle, если модель ошибочно скопировала туда название канала."""
    if handle is None:
        return None
    cleaned = handle.strip()
    if not cleaned:
        return None
    normalized = cleaned.lstrip("@").strip().lower()
    if normalized in _CHANNEL_HANDLE_NOISE:
        return None
    return cleaned


def _apply_post_processing(llm_output: AiLlmOutput, raw_message: str) -> AiLlmOutput:
    """Выполняет нормализацию размеров, очистку contact_handle и защиту от prompt injection."""
    normalized_items = [
        item.model_copy(update={"size": _normalize_size(item.size)})
        for item in llm_output.items
    ]
    sanitized_client = llm_output.client.model_copy(
        update={"contact_handle": _sanitize_contact_handle(llm_output.client.contact_handle)}
    )

    warnings = list(llm_output.warnings)
    deterministic_warnings = detect_prompt_injection_warnings(raw_message)
    if deterministic_warnings and not has_injection_warning(warnings):
        warnings.extend(deterministic_warnings)

    return llm_output.model_copy(
        update={
            "client": sanitized_client,
            "items": normalized_items,
            "warnings": warnings,
        }
    )


_PLACEHOLDER_KEYS = frozenset({"your_groq_key_here", "your_api_key", "your_key_here"})


def _call_groq(user_prompt: str, settings: Settings) -> AiLlmOutput:
    """Вызывает Groq Chat Completions API через httpx с JSON-валидацией."""
    api_key = (settings.llm_api_key or "").strip()
    if not api_key or api_key in _PLACEHOLDER_KEYS:
        raise AiConfigurationError("LLM_API_KEY is not configured for Groq.")
    if not settings.llm_base_url or not settings.llm_base_url.strip():
        raise AiConfigurationError("LLM_BASE_URL is not configured for Groq.")

    secrets = (settings.llm_api_key,)
    endpoint = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": settings.llm_model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": build_groq_system_prompt()},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        response = httpx.post(endpoint, headers=headers, json=body, timeout=30.0)
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPStatusError as exc:
        safe_msg = _sanitize_error_message(
            f"HTTP {exc.response.status_code} from Groq API", secrets
        )
        logger.warning("Groq API HTTP error: %s", safe_msg)
        raise AiProviderError(safe_msg) from None
    except httpx.HTTPError as exc:
        safe_msg = _sanitize_error_message(str(exc), secrets)
        logger.warning("Groq API network error: %s", safe_msg)
        raise AiProviderError(f"Groq API network error: {safe_msg}") from None
    except ValueError:
        raise AiProviderError("Groq API returned non-JSON HTTP body.") from None

    try:
        content = payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise AiProviderError("Unexpected response structure from Groq API.") from None

    if not isinstance(content, str):
        raise AiProviderError("Groq message content must be a JSON string.")

    data = _extract_json_object(content)
    try:
        return AiLlmOutput.model_validate(_coerce_llm_dict(data))
    except ValidationError as exc:
        raise AiProviderError(
            f"Groq output failed schema validation: {exc.error_count()} errors"
        ) from None


def fetch_existing_order_snapshot(order_id: int) -> ExistingOrderSnapshot | None:
    """Выполняет ТОЛЬКО read-only SELECT для получения снимка существующего заказа."""
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    o.id,
                    o.status,
                    o.updated_at,
                    o.deadline_text,
                    o.budget,
                    COALESCE(COUNT(oi.id), 0)::INT AS items_count
                FROM orders o
                LEFT JOIN order_items oi ON oi.order_id = o.id
                WHERE o.id = %s
                GROUP BY o.id
                """,
                (order_id,),
            )
            row = cur.fetchone()

    if not row:
        return None
    return ExistingOrderSnapshot(
        id=row["id"],
        status=row["status"],
        updated_at=row["updated_at"],
        deadline_text=row["deadline_text"],
        budget=float(row["budget"]) if row["budget"] is not None else None,
        items_count=int(row["items_count"]),
    )


def parse_client_message(
    message: str,
    channel: OrderChannel = "Telegram",
    settings: Settings | None = None,
) -> AiParseResponse:
    """Разбирает сообщение клиента через Groq в структурированный AiParseResponse (read-only для БД)."""
    cfg = settings or get_settings()
    user_prompt = build_user_prompt(message=message, channel=channel)
    llm_output = _call_groq(user_prompt=user_prompt, settings=cfg)

    processed = _apply_post_processing(llm_output=llm_output, raw_message=message)

    snapshot: ExistingOrderSnapshot | None = None
    if processed.existing_order_id is not None and processed.existing_order_id > 0:
        snapshot = fetch_existing_order_snapshot(processed.existing_order_id)

    return AiParseResponse(
        **processed.model_dump(),
        existing_order_snapshot=snapshot,
    )
