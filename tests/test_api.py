"""Интеграционные тесты REST API заказов (/api/orders) и healthcheck."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from backend.db import transaction


@contextmanager
def managed_records() -> Iterator[tuple[list[int], list[int]]]:
    """Удаляет все созданные в тесте заказы и клиенты после завершения теста."""
    order_ids: list[int] = []
    client_ids: list[int] = []
    try:
        yield order_ids, client_ids
    finally:
        if order_ids or client_ids:
            with transaction() as conn:
                with conn.cursor() as cur:
                    if order_ids:
                        cur.execute(
                            "DELETE FROM orders WHERE id = ANY(%s)",
                            (order_ids,),
                        )
                    if client_ids:
                        cur.execute(
                            "DELETE FROM clients WHERE id = ANY(%s)",
                            (client_ids,),
                        )


def test_healthcheck(client: TestClient) -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "db": "connected"}


def test_list_orders_returns_seeded_orders_sorted_desc(client: TestClient) -> None:
    resp = client.get("/api/orders")
    assert resp.status_code == 200
    orders = resp.json()
    assert len(orders) >= 200

    ids = [o["id"] for o in orders]
    assert 1043 in ids

    # Проверка сортировки created_at DESC, id DESC
    sort_keys = [(o["created_at"], o["id"]) for o in orders]
    assert sort_keys == sorted(sort_keys, reverse=True)


def test_list_orders_filter_by_status(client: TestClient) -> None:
    resp = client.get("/api/orders", params={"status": "В производстве"})
    assert resp.status_code == 200
    orders = resp.json()
    assert len(orders) > 0
    assert all(o["status"] == "В производстве" for o in orders)
    assert any(o["id"] == 1043 for o in orders)


def test_list_orders_filter_by_channel(client: TestClient) -> None:
    resp = client.get("/api/orders", params={"channel": "Telegram"})
    assert resp.status_code == 200
    orders = resp.json()
    assert len(orders) > 0
    assert all(o["channel"] == "Telegram" for o in orders)
    assert any(o["id"] == 1043 for o in orders)


def test_list_orders_filter_combined_status_and_channel(client: TestClient) -> None:
    resp = client.get(
        "/api/orders",
        params={"status": "В производстве", "channel": "Telegram"},
    )
    assert resp.status_code == 200
    orders = resp.json()
    assert len(orders) > 0
    assert all(
        o["status"] == "В производстве" and o["channel"] == "Telegram"
        for o in orders
    )
    assert any(o["id"] == 1043 for o in orders)


@pytest.mark.parametrize(
    "query",
    [
        "1043",
        "#1043",
        "Елена",
        "елена",
        "+7 900 123-45-67",
        "@elena_portrait",
        "30x40 в подарок",
    ],
)
def test_list_orders_search(client: TestClient, query: str) -> None:
    resp = client.get("/api/orders", params={"search": query})
    assert resp.status_code == 200
    orders = resp.json()
    assert any(o["id"] == 1043 for o in orders), f"Expected #1043 for search={query!r}"


def test_get_order_detail_1043(client: TestClient) -> None:
    resp = client.get("/api/orders/1043")
    assert resp.status_code == 200
    data = resp.json()

    assert data["id"] == 1043
    assert data["channel"] == "Telegram"
    assert data["status"] == "В производстве"
    assert data["total_amount"] == 8500.0
    assert data["client"]["name"] == "Елена"
    assert data["client"]["phone"] == "+7 900 123-45-67"
    assert data["client"]["contact_handle"] == "@elena_portrait"

    assert len(data["items"]) == 1
    assert data["items"][0]["size"] == "30x40"
    assert data["items"][0]["people_count"] == 2
    assert data["items"][0]["price"] == 8500.0

    history = data["status_history"]
    assert len(history) == 5
    assert [h["to_status"] for h in history] == [
        "Новая заявка",
        "Ждём фото",
        "Макет на согласовании",
        "Оплачен",
        "В производстве",
    ]
    assert history[0]["from_status"] is None
    history_sort_keys = [(h["changed_at"], h["id"]) for h in history]
    assert history_sort_keys == sorted(history_sort_keys)


def test_get_order_not_found(client: TestClient) -> None:
    resp = client.get("/api/orders/999999")
    assert resp.status_code == 404


def test_create_draft_order_without_items_and_anonymous_client(
    client: TestClient,
) -> None:
    with managed_records() as (order_ids, client_ids):
        resp = client.post("/api/orders", json={"channel": "VK"})
        assert resp.status_code == 201
        data = resp.json()
        order_ids.append(data["id"])
        client_ids.append(data["client"]["id"])

        assert data["channel"] == "VK"
        assert data["status"] == "Новая заявка"
        assert data["items"] == []
        assert data["total_amount"] == 0.0
        assert data["client"]["name"] is None
        assert data["client"]["phone"] is None
        assert data["client"]["contact_handle"] is None

        assert len(data["status_history"]) == 1
        first_entry = data["status_history"][0]
        assert first_entry["from_status"] is None
        assert first_entry["to_status"] == "Новая заявка"
        assert first_entry["comment"] == "Заказ создан"


def test_create_order_with_items_ignores_injected_status(
    client: TestClient,
    db_conn,
) -> None:
    with managed_records() as (order_ids, client_ids):
        payload = {
            "channel": "WhatsApp",
            "status": "Оплачен",  # попытка подмены статуса должна игнорироваться
            "client": {
                "name": "Тестовая Марина",
                "phone": "+7 999 111-22-33",
                "contact_handle": "@test_marina",
            },
            "deadline_text": "к 15 марта",
            "budget": 15000.0,
            "summary": "Тестовый заказ двух портретов",
            "raw_message": "Хочу два портрета на металле",
            "items": [
                {
                    "size": "30x40",
                    "people_count": 1,
                    "has_pets": False,
                    "description": "Портрет 1",
                    "price": 7900.0,
                },
                {
                    "size": "20x30",
                    "people_count": 2,
                    "has_pets": True,
                    "description": "Портрет 2",
                    "price": 4900.0,
                },
            ],
        }

        resp = client.post("/api/orders", json=payload)
        assert resp.status_code == 201
        data = resp.json()
        order_ids.append(data["id"])
        client_ids.append(data["client"]["id"])

        assert data["status"] == "Новая заявка"
        assert data["total_amount"] == 12800.0
        assert data["budget"] == 15000.0
        assert data["deadline_text"] == "к 15 марта"
        assert data["client"]["name"] == "Тестовая Марина"
        assert len(data["items"]) == 2
        assert data["items"][0]["id"] < data["items"][1]["id"]
        assert data["items"][1]["has_pets"] is True

        # Проверяем реальное состояние в БД (атомарность записи в orders + history)
        with db_conn.cursor() as cur:
            cur.execute("SELECT status FROM orders WHERE id = %s", (data["id"],))
            row = cur.fetchone()
            assert row is not None and row["status"] == "Новая заявка"

            cur.execute(
                "SELECT from_status, to_status, comment FROM order_status_history WHERE order_id = %s",
                (data["id"],),
            )
            hist_rows = cur.fetchall()
            assert len(hist_rows) == 1
            assert hist_rows[0]["from_status"] is None
            assert hist_rows[0]["to_status"] == "Новая заявка"
            assert hist_rows[0]["comment"] == "Заказ создан"


def test_create_order_with_existing_and_missing_client_id(
    client: TestClient,
) -> None:
    # Несуществующий client_id -> 404
    missing_resp = client.post(
        "/api/orders",
        json={"channel": "сайт", "client_id": 99999999},
    )
    assert missing_resp.status_code == 404

    with managed_records() as (order_ids, client_ids):
        # Создаём первый заказ, чтобы получить валидный client_id
        first = client.post(
            "/api/orders",
            json={
                "channel": "сайт",
                "client": {"name": "Постоянный клиент", "phone": "+7 901 000-00-00"},
            },
        )
        assert first.status_code == 201
        first_data = first.json()
        order_ids.append(first_data["id"])
        existing_client_id = first_data["client"]["id"]
        client_ids.append(existing_client_id)

        second = client.post(
            "/api/orders",
            json={"channel": "Telegram", "client_id": existing_client_id},
        )
        assert second.status_code == 201
        second_data = second.json()
        order_ids.append(second_data["id"])

        assert second_data["client"]["id"] == existing_client_id
        assert second_data["client"]["name"] == "Постоянный клиент"


def test_patch_order_status_updates_order_and_appends_history(
    client: TestClient,
    db_conn,
) -> None:
    with managed_records() as (order_ids, client_ids):
        created = client.post(
            "/api/orders",
            json={"channel": "Telegram", "client": {"name": "Проверка статусов"}},
        )
        assert created.status_code == 201
        order_id = created.json()["id"]
        order_ids.append(order_id)
        client_ids.append(created.json()["client"]["id"])

        r1 = client.patch(
            f"/api/orders/{order_id}/status",
            json={"status": "Ждём фото", "comment": "Запросили фото у клиента"},
        )
        assert r1.status_code == 200
        d1 = r1.json()
        assert d1["status"] == "Ждём фото"
        assert len(d1["status_history"]) == 2
        assert d1["status_history"][1]["from_status"] == "Новая заявка"
        assert d1["status_history"][1]["to_status"] == "Ждём фото"
        assert d1["status_history"][1]["comment"] == "Запросили фото у клиента"

        r2 = client.patch(
            f"/api/orders/{order_id}/status",
            json={"status": "Оплачен", "comment": "Оплата получена"},
        )
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["status"] == "Оплачен"
        assert len(d2["status_history"]) == 3
        assert d2["status_history"][2]["from_status"] == "Ждём фото"
        assert d2["status_history"][2]["to_status"] == "Оплачен"

        with db_conn.cursor() as cur:
            cur.execute("SELECT status FROM orders WHERE id = %s", (order_id,))
            assert cur.fetchone()["status"] == "Оплачен"
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM order_status_history WHERE order_id = %s",
                (order_id,),
            )
            assert cur.fetchone()["cnt"] == 3


@pytest.mark.parametrize(
    "intermediate_status",
    ["Новая заявка", "В производстве", "Отправлен", "Получен"],
)
def test_patch_order_status_cancel_from_any_status(
    client: TestClient,
    intermediate_status: str,
) -> None:
    with managed_records() as (order_ids, client_ids):
        created = client.post(
            "/api/orders",
            json={"channel": "VK", "client": {"name": "Тест отмены"}},
        )
        assert created.status_code == 201
        order_id = created.json()["id"]
        order_ids.append(order_id)
        client_ids.append(created.json()["client"]["id"])

        if intermediate_status != "Новая заявка":
            step = client.patch(
                f"/api/orders/{order_id}/status",
                json={"status": intermediate_status},
            )
            assert step.status_code == 200

        cancelled = client.patch(
            f"/api/orders/{order_id}/status",
            json={"status": "Отменён", "comment": "Отмена клиентом"},
        )
        assert cancelled.status_code == 200
        data = cancelled.json()
        assert data["status"] == "Отменён"
        last_entry = data["status_history"][-1]
        assert last_entry["from_status"] == intermediate_status
        assert last_entry["to_status"] == "Отменён"
        assert last_entry["comment"] == "Отмена клиентом"


def test_patch_order_status_not_found(client: TestClient) -> None:
    resp = client.patch(
        "/api/orders/999999/status",
        json={"status": "Отменён", "comment": "Не существует"},
    )
    assert resp.status_code == 404


def test_create_order_with_unpriced_item_sets_zero_total(
    client: TestClient,
) -> None:
    with managed_records() as (order_ids, client_ids):
        resp = client.post(
            "/api/orders",
            json={
                "channel": "Telegram",
                "client": {"name": "Клиент без цены"},
                "items": [
                    {
                        "size": "30x40",
                        "people_count": 1,
                        "has_pets": False,
                        "description": "Портрет мамы",
                        "price": None,
                    }
                ],
            },
        )
        assert resp.status_code == 201
        data = resp.json()
        order_ids.append(data["id"])
        client_ids.append(data["client"]["id"])

        assert data["total_amount"] == 0.0
        assert len(data["items"]) == 1
        assert data["items"][0]["price"] is None


def test_create_order_preserves_item_tags(client: TestClient) -> None:
    with managed_records() as (order_ids, client_ids):
        resp = client.post(
            "/api/orders",
            json={
                "channel": "Telegram",
                "client": {"name": "Тест тегов"},
                "items": [
                    {
                        "size": "30x40",
                        "people_count": 2,
                        "has_pets": True,
                        "has_frame": True,
                        "is_gift": True,
                        "description": "Подарочный портрет в раме с питомцем",
                        "price": 9500.0,
                    },
                    {
                        "size": "20x30",
                        "people_count": 1,
                        "description": "Стандартный портрет без доп. тегов",
                        "price": 5500.0,
                    },
                ],
            },
        )
        assert resp.status_code == 201
        data = resp.json()
        order_ids.append(data["id"])
        client_ids.append(data["client"]["id"])

        assert len(data["items"]) == 2
        assert data["items"][0]["has_pets"] is True
        assert data["items"][0]["has_frame"] is True
        assert data["items"][0]["is_gift"] is True
        assert data["items"][1]["has_pets"] is False
        assert data["items"][1]["has_frame"] is False
        assert data["items"][1]["is_gift"] is False

        detail_resp = client.get(f"/api/orders/{data['id']}")
        assert detail_resp.status_code == 200
        detail = detail_resp.json()
        assert detail["items"][0]["has_frame"] is True
        assert detail["items"][0]["is_gift"] is True
        assert detail["items"][1]["has_frame"] is False
        assert detail["items"][1]["is_gift"] is False


def test_normalize_database_url_handles_neon_snippet_and_masks_api_key() -> None:
    from backend.config import Settings, normalize_database_url

    assert (
        normalize_database_url(
            "  psql 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require'  "
        )
        == "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require"
    )
    assert (
        normalize_database_url('"postgres://user:pass@host:5432/crm"')
        == "postgresql://user:pass@host:5432/crm"
    )

    secret_key = "gsk_TEST_API_KEY_MUST_NOT_LEAK"
    with pytest.raises(ValueError) as exc_info:
        normalize_database_url(secret_key)
    assert secret_key not in str(exc_info.value)

    cfg = Settings(database_url="psql 'postgresql://u:p@h/db?sslmode=require'")
    assert cfg.database_url == "postgresql://u:p@h/db?sslmode=require"

