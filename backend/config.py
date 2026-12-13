"""Конфигурация приложения из переменных окружения (.env)."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def normalize_database_url(raw: str) -> str:
    """Очищает DATABASE_URL от кавычек/префикса `psql` и проверяет формат PostgreSQL URI."""
    cleaned = raw.strip()
    if cleaned.lower().startswith("psql "):
        cleaned = cleaned[5:].strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ("'", '"'):
        cleaned = cleaned[1:-1].strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://") :]

    if not cleaned or not (cleaned.startswith("postgresql://") or "dbname=" in cleaned):
        raise ValueError(
            "Invalid DATABASE_URL: expected a PostgreSQL URI like "
            "'postgresql://user:pass@host/db?sslmode=require' "
            "(check Render Environment: make sure an API key was not pasted into DATABASE_URL)."
        )
    return cleaned


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql://crm:crm@localhost:5432/crm"
    cors_origins: str = "http://localhost:3000,http://localhost:5173"
    auto_seed: bool = True

    db_pool_min_size: int = 1
    db_pool_max_size: int = 10

    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_api_key: str | None = None
    llm_model: str = "openai/gpt-oss-120b"

    @field_validator("database_url", mode="before")
    @classmethod
    def _validate_database_url(cls, value: str) -> str:
        return normalize_database_url(value) if isinstance(value, str) else value

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
