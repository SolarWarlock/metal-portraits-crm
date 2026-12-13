"""Модуль ИИ-разбора клиентских сообщений (Gemini + OpenAI-compatible)."""

from backend.ai.parser import (
    AiConfigurationError,
    AiParserError,
    AiProviderError,
    parse_client_message,
)

__all__ = [
    "AiConfigurationError",
    "AiParserError",
    "AiProviderError",
    "parse_client_message",
]
