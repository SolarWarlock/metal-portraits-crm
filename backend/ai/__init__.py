"""Модуль ИИ-разбора клиентских сообщений (Groq OpenAI-compatible API)."""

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
