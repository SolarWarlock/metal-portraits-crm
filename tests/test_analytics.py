"""Интеграционные тесты чистой SQL-аналитики (db/analytics.sql, db/views.sql, /api/analytics/summary)."""

from __future__ import annotations

import re
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from fastapi.testclient import TestClient

from backend.db import DB_DIR, apply_views_if_exists, transaction
from backend.schemas import FINAL_STATUSES, ORDER_CHANNELS, ORDER_STATUSES
from backend.services.analytics import load_analytics_queries

EXPECTED_QUERIES = {
    "monthly_revenue",
    "status_funnel",
    "channel_metrics",
    "avg_payment_to_shipping",
    "stuck_orders",
}


@contextmanager
def managed_records() -> Iterator[tuple[list[int], list[int]]]:
    """Удаляет все синтетические заказы и клиенты после завершения теста."""
    order_ids: list[int] = []
    client_ids: list[int] = []
    try:
        yield order_ids, client_ids
    finally:
        if order_ids or client_ids:
            with transaction() as conn:
                with conn.cursor() as cur:
                    if order_ids:
                        cur.execute("DELETE FROM orders WHERE id = ANY(%s)", (order_ids,))
                    if client_ids:
                        cur.execute("DELETE FROM clients WHERE id = ANY(%s)", (client_ids,))


def test_analytics_sql_file_has_all_five_named_queries() -> None:
    sql_path = DB_DIR / "analytics.sql"
    assert sql_path.exists(), "db/analytics.sql must exist"

    queries = load_analytics_queries(sql_path)
    assert set(queries.keys()) == EXPECTED_QUERIES
    for name, sql in queries.items():
        assert "SELECT" in sql.upper(), f"Query {name} must contain SELECT"

    # Убеждаемся, что Python-сервис не дублирует SQL-запросы внутри кода
    service_path = Path(__file__).resolve().parent.parent / "backend" / "services" / "analytics.py"
    service_src = service_path.read_text(encoding="utf-8")
    assert "FROM order_status_history" not in service_src
    assert "FROM order_items" not in service_src


def test_analytics_summary_endpoint_seeded_data(client: TestClient) -> None:
    resp = client.get("/api/analytics/summary")
    assert resp.status_code == 200
    data = resp.json()

    # 1. monthly_revenue
    monthly = data["monthly_revenue"]
    assert len(monthly) > 0
    months = [row["month"] for row in monthly]
    assert all(re.fullmatch(r"\d{4}-\d{2}", m) for m in months)
    assert months == sorted(months)
    assert all(row["orders_count"] > 0 and row["revenue"] >= 0 for row in monthly)
    assert sum(row["revenue"] for row in monthly) > 0

    # 2. status_funnel
    funnel = data["status_funnel"]
    assert len(funnel) == 8
    assert [row["step_order"] for row in funnel] == [1, 2, 3, 4, 5, 6, 7, 8]
    assert [row["status"] for row in funnel] == list(ORDER_STATUSES)
    assert funnel[0]["orders_count"] >= 200

    # 3. channel_metrics
    channels = data["channel_metrics"]
    assert len(channels) == 4
    assert {row["channel"] for row in channels} == set(ORDER_CHANNELS)
    assert sum(row["total_orders"] for row in channels) >= 200
    for row in channels:
        assert row["paid_orders"] <= row["total_orders"]
        assert 0.0 <= row["conversion_rate_pct"] <= 100.0
        assert row["avg_check"] >= 0.0

    # 4. avg_payment_to_shipping
    avg_ship = data["avg_payment_to_shipping"]
    assert avg_ship["sample_size"] > 0
    assert avg_ship["avg_days"] is not None
    assert avg_ship["avg_days"] > 0

    # 5. stuck_orders
    stuck = data["stuck_orders"]
    assert len(stuck) >= 10
    days_list = [row["days_in_status"] for row in stuck]
    assert days_list == sorted(days_list, reverse=True)
    assert all(row["days_in_status"] > 5.0 for row in stuck)
    assert all(row["status"] not in FINAL_STATUSES for row in stuck)

    order_1043 = next((row for row in stuck if row["order_id"] == 1043), None)
    assert order_1043 is not None, "Seeded order #1043 must be in stuck_orders"
    assert order_1043["client_name"] == "Елена"
    assert order_1043["channel"] == "Telegram"
    assert order_1043["status"] == "В производстве"
    assert order_1043["total_amount"] == 8500.0
    assert order_1043["days_in_status"] >= 20.0


def test_stuck_orders_excludes_final_statuses_and_includes_active_old(
    client: TestClient,
) -> None:
    now = datetime.now(timezone.utc)
    old_ts = now - timedelta(days=12)

    with managed_records() as (order_ids, client_ids):
        with transaction() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO clients (name) VALUES (%s) RETURNING id",
                    ("Клиент проверки зависших",),
                )
                cid = cur.fetchone()["id"]
                client_ids.append(cid)

                created_map: dict[str, int] = {}
                for status_name in ("Ждём фото", "Получен", "Отменён"):
                    cur.execute(
                        """
                        INSERT INTO orders (client_id, channel, status, created_at, updated_at)
                        VALUES (%s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (cid, "Telegram", status_name, old_ts, old_ts),
                    )
                    oid = cur.fetchone()["id"]
                    order_ids.append(oid)
                    created_map[status_name] = oid

                    cur.execute(
                        """
                        INSERT INTO order_status_history (order_id, from_status, to_status, changed_at)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (oid, None, status_name, old_ts),
                    )

        resp = client.get("/api/analytics/summary")
        assert resp.status_code == 200
        stuck_ids = {row["order_id"] for row in resp.json()["stuck_orders"]}

        assert created_map["Ждём фото"] in stuck_ids
        assert created_map["Получен"] not in stuck_ids
        assert created_map["Отменён"] not in stuck_ids


def test_cancelled_after_payment_excluded_from_revenue_and_paid_metrics(
    client: TestClient,
) -> None:
    baseline = client.get("/api/analytics/summary").json()
    base_total_rev = sum(r["revenue"] for r in baseline["monthly_revenue"])
    base_vk = next(r for r in baseline["channel_metrics"] if r["channel"] == "VK")

    now = datetime.now(timezone.utc)
    with managed_records() as (order_ids, client_ids):
        with transaction() as conn:
            with conn.cursor() as cur:
                cur.execute("INSERT INTO clients (name) VALUES (%s) RETURNING id", ("Отмена после оплаты",))
                cid = cur.fetchone()["id"]
                client_ids.append(cid)

                cur.execute(
                    """
                    INSERT INTO orders (client_id, channel, status, created_at, updated_at)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING id
                    """,
                    (cid, "VK", "Отменён", now - timedelta(days=3), now - timedelta(days=1)),
                )
                oid = cur.fetchone()["id"]
                order_ids.append(oid)

                cur.execute(
                    "INSERT INTO order_items (order_id, size, price) VALUES (%s, %s, %s)",
                    (oid, "50x70", Decimal("50000.00")),
                )

                for from_s, to_s, ts in [
                    (None, "Новая заявка", now - timedelta(days=3)),
                    ("Новая заявка", "Оплачен", now - timedelta(days=2)),
                    ("Оплачен", "Отменён", now - timedelta(days=1)),
                ]:
                    cur.execute(
                        """
                        INSERT INTO order_status_history (order_id, from_status, to_status, changed_at)
                        VALUES (%s, %s, %s, %s)
                        """,
                        (oid, from_s, to_s, ts),
                    )

        after = client.get("/api/analytics/summary").json()
        after_total_rev = sum(r["revenue"] for r in after["monthly_revenue"])
        after_vk = next(r for r in after["channel_metrics"] if r["channel"] == "VK")

        assert after_total_rev == base_total_rev
        assert after_vk["total_orders"] == base_vk["total_orders"] + 1
        assert after_vk["paid_orders"] == base_vk["paid_orders"]


def test_avg_payment_to_shipping_counts_only_valid_intervals(
    client: TestClient,
) -> None:
    baseline = client.get("/api/analytics/summary").json()["avg_payment_to_shipping"]
    now = datetime.now(timezone.utc)

    with managed_records() as (order_ids, client_ids):
        with transaction() as conn:
            with conn.cursor() as cur:
                cur.execute("INSERT INTO clients (name) VALUES (%s) RETURNING id", ("Доставка тест",))
                cid = cur.fetchone()["id"]
                client_ids.append(cid)

                # Валидный заказ: оплачен 10 дней назад, отправлен 6 дней назад (4 дня)
                cur.execute(
                    "INSERT INTO orders (client_id, channel, status) VALUES (%s, %s, %s) RETURNING id",
                    (cid, "сайт", "Отправлен"),
                )
                valid_oid = cur.fetchone()["id"]
                order_ids.append(valid_oid)
                cur.execute(
                    "INSERT INTO order_status_history (order_id, from_status, to_status, changed_at) VALUES (%s, %s, %s, %s)",
                    (valid_oid, None, "Оплачен", now - timedelta(days=10)),
                )
                cur.execute(
                    "INSERT INTO order_status_history (order_id, from_status, to_status, changed_at) VALUES (%s, %s, %s, %s)",
                    (valid_oid, "Оплачен", "Отправлен", now - timedelta(days=6)),
                )

                # Аномальный заказ: отправлен раньше оплаты -> не должен попасть в выборку
                cur.execute(
                    "INSERT INTO orders (client_id, channel, status) VALUES (%s, %s, %s) RETURNING id",
                    (cid, "сайт", "Отправлен"),
                )
                invalid_oid = cur.fetchone()["id"]
                order_ids.append(invalid_oid)
                cur.execute(
                    "INSERT INTO order_status_history (order_id, from_status, to_status, changed_at) VALUES (%s, %s, %s, %s)",
                    (invalid_oid, None, "Отправлен", now - timedelta(days=8)),
                )
                cur.execute(
                    "INSERT INTO order_status_history (order_id, from_status, to_status, changed_at) VALUES (%s, %s, %s, %s)",
                    (invalid_oid, "Отправлен", "Оплачен", now - timedelta(days=5)),
                )

        after = client.get("/api/analytics/summary").json()["avg_payment_to_shipping"]
        assert after["sample_size"] == baseline["sample_size"] + 1


def test_views_sql_applies_idempotently_and_matches_api(
    client: TestClient,
    db_conn,
) -> None:
    views_path = DB_DIR / "views.sql"
    assert views_path.exists(), "db/views.sql must exist"

    # Идемпотентное повторное применение views.sql
    assert apply_views_if_exists() is True
    assert apply_views_if_exists() is True

    api_data = client.get("/api/analytics/summary").json()

    with db_conn.cursor() as cur:
        cur.execute("SELECT * FROM v_monthly_revenue")
        v_monthly = cur.fetchall()
        assert len(v_monthly) == len(api_data["monthly_revenue"])
        assert [r["month"] for r in v_monthly] == [r["month"] for r in api_data["monthly_revenue"]]

        cur.execute("SELECT * FROM v_status_funnel")
        v_funnel = cur.fetchall()
        assert len(v_funnel) == 8
        assert [r["orders_count"] for r in v_funnel] == [r["orders_count"] for r in api_data["status_funnel"]]

        cur.execute("SELECT * FROM v_channel_metrics")
        v_channels = cur.fetchall()
        assert len(v_channels) == 4
        assert [r["channel"] for r in v_channels] == [r["channel"] for r in api_data["channel_metrics"]]

        cur.execute("SELECT * FROM v_avg_payment_to_shipping")
        v_avg = cur.fetchone()
        assert v_avg["sample_size"] == api_data["avg_payment_to_shipping"]["sample_size"]

        cur.execute("SELECT * FROM v_stuck_orders")
        v_stuck = cur.fetchall()
        assert [r["order_id"] for r in v_stuck] == [r["order_id"] for r in api_data["stuck_orders"]]
