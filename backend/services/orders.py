"""SQL-сервис работы с заказами, клиентами, изделиями и историей статусов (psycopg v3, без ORM)."""

from __future__ import annotations

import psycopg

from backend.db import get_connection, transaction
from backend.schemas import (
    ClientRead,
    OrderChannel,
    OrderCreate,
    OrderDetail,
    OrderItemRead,
    OrderListItem,
    OrderStatus,
    OrderStatusUpdate,
    StatusHistoryRead,
)

INITIAL_ORDER_STATUS: OrderStatus = "Новая заявка"
INITIAL_STATUS_COMMENT = "Заказ создан"


class OrderNotFoundError(Exception):
    """Вызывается, если заказ с указанным ID не найден."""


class ClientNotFoundError(Exception):
    """Вызывается, если передан несуществующий client_id."""


def _fetch_order_detail(conn: psycopg.Connection, order_id: int) -> OrderDetail | None:
    """Читает карточку заказа, клиента, изделия и историю статусов в рамках переданного соединения."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT
                o.id,
                o.channel,
                o.status,
                o.deadline_text,
                o.budget,
                o.summary,
                o.raw_message,
                o.photo_url,
                o.created_at,
                o.updated_at,
                COALESCE(agg.total_amount, 0) AS total_amount,
                c.id AS client_id,
                c.name AS client_name,
                c.phone AS client_phone,
                c.contact_handle AS client_contact_handle
            FROM orders o
            JOIN clients c ON c.id = o.client_id
            LEFT JOIN (
                SELECT order_id, COALESCE(SUM(price), 0) AS total_amount
                FROM order_items
                GROUP BY order_id
            ) agg ON agg.order_id = o.id
            WHERE o.id = %s
            """,
            (order_id,),
        )
        order_row = cur.fetchone()
        if order_row is None:
            return None

        cur.execute(
            """
            SELECT id, size, people_count, has_pets, has_frame, is_gift, description, price
            FROM order_items
            WHERE order_id = %s
            ORDER BY id ASC
            """,
            (order_id,),
        )
        item_rows = cur.fetchall()

        cur.execute(
            """
            SELECT id, from_status, to_status, comment, changed_at
            FROM order_status_history
            WHERE order_id = %s
            ORDER BY changed_at ASC, id ASC
            """,
            (order_id,),
        )
        history_rows = cur.fetchall()

    return OrderDetail(
        id=order_row["id"],
        channel=order_row["channel"],
        status=order_row["status"],
        deadline_text=order_row["deadline_text"],
        budget=float(order_row["budget"]) if order_row["budget"] is not None else None,
        summary=order_row["summary"],
        raw_message=order_row["raw_message"],
        photo_url=order_row["photo_url"],
        total_amount=float(order_row["total_amount"]),
        created_at=order_row["created_at"],
        updated_at=order_row["updated_at"],
        client=ClientRead(
            id=order_row["client_id"],
            name=order_row["client_name"],
            phone=order_row["client_phone"],
            contact_handle=order_row["client_contact_handle"],
        ),
        items=[
            OrderItemRead(
                id=row["id"],
                size=row["size"],
                people_count=row["people_count"],
                has_pets=row["has_pets"],
                has_frame=row["has_frame"],
                is_gift=row["is_gift"],
                description=row["description"],
                price=float(row["price"]) if row["price"] is not None else None,
            )
            for row in item_rows
        ],
        status_history=[
            StatusHistoryRead(
                id=row["id"],
                from_status=row["from_status"],
                to_status=row["to_status"],
                comment=row["comment"],
                changed_at=row["changed_at"],
            )
            for row in history_rows
        ],
    )


def list_orders(
    *,
    status_filter: OrderStatus | None = None,
    channel: OrderChannel | None = None,
    search: str | None = None,
) -> list[OrderListItem]:
    """Возвращает список заказов с опциональной фильтрацией и поиском."""
    conditions: list[str] = []
    params: list[object] = []

    if status_filter is not None:
        conditions.append("o.status = %s")
        params.append(status_filter)

    if channel is not None:
        conditions.append("o.channel = %s")
        params.append(channel)

    if search is not None and search.strip():
        query = search.strip()
        pattern = f"%{query}%"
        id_query = query[1:] if query.startswith("#") and query[1:].isdigit() else query
        id_pattern = f"%{id_query}%"
        conditions.append(
            """(
                COALESCE(c.name, '') ILIKE %s
                OR COALESCE(c.phone, '') ILIKE %s
                OR COALESCE(c.contact_handle, '') ILIKE %s
                OR COALESCE(o.summary, '') ILIKE %s
                OR CAST(o.id AS TEXT) ILIKE %s
            )"""
        )
        params.extend([pattern, pattern, pattern, pattern, id_pattern])

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    sql = f"""
        SELECT
            o.id,
            c.name AS client_name,
            c.phone AS client_phone,
            o.channel,
            o.status,
            COALESCE(agg.items_count, 0)::INT AS items_count,
            COALESCE(agg.total_amount, 0) AS total_amount,
            o.deadline_text,
            o.created_at,
            o.updated_at
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        LEFT JOIN (
            SELECT
                order_id,
                COUNT(*) AS items_count,
                COALESCE(SUM(price), 0) AS total_amount
            FROM order_items
            GROUP BY order_id
        ) agg ON agg.order_id = o.id
        {where_clause}
        ORDER BY o.created_at DESC, o.id DESC
    """

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

    return [
        OrderListItem(
            id=row["id"],
            client_name=row["client_name"],
            client_phone=row["client_phone"],
            channel=row["channel"],
            status=row["status"],
            items_count=row["items_count"],
            total_amount=float(row["total_amount"]),
            deadline_text=row["deadline_text"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )
        for row in rows
    ]


def get_order(order_id: int) -> OrderDetail:
    """Возвращает подробную карточку заказа или бросает OrderNotFoundError."""
    with get_connection() as conn:
        order = _fetch_order_detail(conn, order_id)
    if order is None:
        raise OrderNotFoundError(f"Order {order_id} not found")
    return order


def create_order(payload: OrderCreate) -> OrderDetail:
    """Атомарно создаёт клиента (при необходимости), заказ в статусе 'Новая заявка', изделия и историю."""
    with transaction() as conn:
        with conn.cursor() as cur:
            if payload.client_id is not None:
                cur.execute("SELECT id FROM clients WHERE id = %s", (payload.client_id,))
                if cur.fetchone() is None:
                    raise ClientNotFoundError(f"Client {payload.client_id} not found")
                client_id = payload.client_id
            else:
                client_name = payload.client.name if payload.client else None
                client_phone = payload.client.phone if payload.client else None
                client_handle = payload.client.contact_handle if payload.client else None
                cur.execute(
                    """
                    INSERT INTO clients (name, phone, contact_handle)
                    VALUES (%s, %s, %s)
                    RETURNING id
                    """,
                    (client_name, client_phone, client_handle),
                )
                client_id = cur.fetchone()["id"]

            # Стартовый статус жёстко задаётся бэкендом («Новая заявка»)
            cur.execute(
                """
                INSERT INTO orders (
                    client_id,
                    channel,
                    status,
                    deadline_text,
                    budget,
                    summary,
                    raw_message,
                    photo_url
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
                """,
                (
                    client_id,
                    payload.channel,
                    INITIAL_ORDER_STATUS,
                    payload.deadline_text,
                    payload.budget,
                    payload.summary,
                    payload.raw_message,
                    payload.photo_url,
                ),
            )
            order_id = cur.fetchone()["id"]

            for item in payload.items:
                cur.execute(
                    """
                    INSERT INTO order_items (
                        order_id,
                        size,
                        people_count,
                        has_pets,
                        has_frame,
                        is_gift,
                        description,
                        price
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        order_id,
                        item.size,
                        item.people_count,
                        item.has_pets,
                        item.has_frame,
                        item.is_gift,
                        item.description,
                        item.price,
                    ),
                )

            cur.execute(
                """
                INSERT INTO order_status_history (
                    order_id,
                    from_status,
                    to_status,
                    comment
                )
                VALUES (%s, %s, %s, %s)
                """,
                (order_id, None, INITIAL_ORDER_STATUS, INITIAL_STATUS_COMMENT),
            )

        order = _fetch_order_detail(conn, order_id)
        assert order is not None
        return order


def update_order_status(order_id: int, payload: OrderStatusUpdate) -> OrderDetail:
    """Атомарно обновляет статус заказа и добавляет запись в order_status_history."""
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, status FROM orders WHERE id = %s FOR UPDATE",
                (order_id,),
            )
            existing = cur.fetchone()
            if existing is None:
                raise OrderNotFoundError(f"Order {order_id} not found")

            previous_status = existing["status"]

            cur.execute(
                """
                UPDATE orders
                SET status = %s, updated_at = NOW()
                WHERE id = %s
                """,
                (payload.status, order_id),
            )

            cur.execute(
                """
                INSERT INTO order_status_history (
                    order_id,
                    from_status,
                    to_status,
                    comment
                )
                VALUES (%s, %s, %s, %s)
                """,
                (order_id, previous_status, payload.status, payload.comment),
            )

        order = _fetch_order_detail(conn, order_id)
        assert order is not None
        return order
