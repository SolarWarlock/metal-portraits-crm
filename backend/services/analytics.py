"""Сервис чистой SQL-аналитики: читает и выполняет запросы напрямую из db/analytics.sql."""

from __future__ import annotations

from pathlib import Path

from backend.db import DB_DIR, get_connection
from backend.schemas import (
    AnalyticsSummary,
    AvgPaymentToShipping,
    ChannelMetricItem,
    MonthlyRevenueItem,
    StatusFunnelItem,
    StuckOrderItem,
)

ANALYTICS_SQL_PATH = DB_DIR / "analytics.sql"
QUERY_MARKER_PREFIX = "-- name:"
REQUIRED_QUERIES = (
    "monthly_revenue",
    "status_funnel",
    "channel_metrics",
    "avg_payment_to_shipping",
    "stuck_orders",
)


def load_analytics_queries(sql_path: Path | None = None) -> dict[str, str]:
    """Парсит именованные SQL-запросы из файла db/analytics.sql по маркерам `-- name: <key>`."""
    path = sql_path or ANALYTICS_SQL_PATH
    content = path.read_text(encoding="utf-8")

    queries: dict[str, str] = {}
    current_name: str | None = None
    buffer: list[str] = []

    def _flush() -> None:
        if current_name is not None:
            sql_text = "\n".join(buffer).strip()
            if sql_text:
                queries[current_name] = sql_text

    for line in content.splitlines():
        stripped = line.strip()
        if stripped.startswith(QUERY_MARKER_PREFIX):
            _flush()
            current_name = stripped[len(QUERY_MARKER_PREFIX) :].strip()
            buffer = []
        elif current_name is not None:
            buffer.append(line)

    _flush()

    missing = [name for name in REQUIRED_QUERIES if name not in queries]
    if missing:
        raise ValueError(
            f"Missing required analytics SQL queries in {path}: {', '.join(missing)}"
        )

    return queries


def get_analytics_summary(sql_path: Path | None = None) -> AnalyticsSummary:
    """Выполняет все 5 отчётов из db/analytics.sql и собирает сводку AnalyticsSummary."""
    queries = load_analytics_queries(sql_path)

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(queries["monthly_revenue"])
            monthly_rows = cur.fetchall()

            cur.execute(queries["status_funnel"])
            funnel_rows = cur.fetchall()

            cur.execute(queries["channel_metrics"])
            channel_rows = cur.fetchall()

            cur.execute(queries["avg_payment_to_shipping"])
            avg_row = cur.fetchone()

            cur.execute(queries["stuck_orders"])
            stuck_rows = cur.fetchall()

    avg_shipping = (
        AvgPaymentToShipping(
            avg_days=float(avg_row["avg_days"])
            if avg_row["avg_days"] is not None
            else None,
            sample_size=int(avg_row["sample_size"]),
        )
        if avg_row is not None
        else AvgPaymentToShipping()
    )

    return AnalyticsSummary(
        monthly_revenue=[
            MonthlyRevenueItem(
                month=row["month"],
                orders_count=int(row["orders_count"]),
                revenue=float(row["revenue"]),
            )
            for row in monthly_rows
        ],
        status_funnel=[
            StatusFunnelItem(
                status=row["status"],
                step_order=int(row["step_order"]),
                orders_count=int(row["orders_count"]),
            )
            for row in funnel_rows
        ],
        channel_metrics=[
            ChannelMetricItem(
                channel=row["channel"],
                total_orders=int(row["total_orders"]),
                paid_orders=int(row["paid_orders"]),
                conversion_rate_pct=float(row["conversion_rate_pct"]),
                avg_check=float(row["avg_check"]),
            )
            for row in channel_rows
        ],
        avg_payment_to_shipping=avg_shipping,
        stuck_orders=[
            StuckOrderItem(
                order_id=int(row["order_id"]),
                client_name=row["client_name"],
                channel=row["channel"],
                status=row["status"],
                status_since=row["status_since"],
                days_in_status=float(row["days_in_status"]),
                total_amount=float(row["total_amount"]),
            )
            for row in stuck_rows
        ],
    )
