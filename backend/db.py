"""Пул соединений PostgreSQL (psycopg v3 + psycopg_pool) и хелперы транзакций."""

from __future__ import annotations

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from backend.config import get_settings

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DB_DIR = PROJECT_ROOT / "db"

_pool: ConnectionPool | None = None


def init_pool() -> ConnectionPool:
    """Создаёт и открывает глобальный пул соединений PostgreSQL."""
    global _pool
    if _pool is not None:
        return _pool

    settings = get_settings()
    _pool = ConnectionPool(
        conninfo=settings.database_url,
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
        kwargs={"row_factory": dict_row},
        check=ConnectionPool.check_connection,
        open=True,
    )
    _pool.wait()
    logger.info("PostgreSQL connection pool initialized.")
    return _pool


def close_pool() -> None:
    """Корректно закрывает пул соединений при остановке приложения."""
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None
        logger.info("PostgreSQL connection pool closed.")


def get_pool() -> ConnectionPool:
    if _pool is None:
        return init_pool()
    return _pool


@contextmanager
def get_connection() -> Iterator[psycopg.Connection]:
    """Возвращает соединение из пула для чтения/запросов."""
    with get_pool().connection() as conn:
        yield conn


@contextmanager
def transaction() -> Iterator[psycopg.Connection]:
    """Открывает соединение и SQL-транзакцию (авто-commit / авто-rollback)."""
    with get_pool().connection() as conn:
        with conn.transaction():
            yield conn


def check_db_health() -> bool:
    """Проверяет доступность PostgreSQL простым запросом SELECT 1."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1 AS ok")
                row = cur.fetchone()
                return bool(row and row["ok"] == 1)
    except Exception:
        logger.exception("Database healthcheck failed.")
        return False


def apply_views_if_exists() -> bool:
    """Применяет db/views.sql при старте бэкенда, если файл существует и не пуст."""
    views_path = DB_DIR / "views.sql"
    if not views_path.exists():
        logger.info("db/views.sql not found — skipping views initialization.")
        return False

    sql = views_path.read_text(encoding="utf-8").strip()
    if not sql:
        logger.info("db/views.sql is empty — skipping views initialization.")
        return False

    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(sql)

    logger.info("Applied SQL views from %s.", views_path)
    return True
