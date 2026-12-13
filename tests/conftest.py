"""Общие pytest-фикстуры для тестов API, аналитики и ИИ-парсера."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.db import get_connection
from backend.main import app


@pytest.fixture(scope="session")
def client() -> TestClient:
    """FastAPI TestClient с активным lifespan (инициализированным пулом БД)."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_conn():
    """Прямое подключение к PostgreSQL из пула для проверок состояния БД."""
    with get_connection() as conn:
        yield conn
