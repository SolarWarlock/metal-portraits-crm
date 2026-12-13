"""Роутер заказов (/api/orders): список, карточка, создание и смена статуса."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, status

from backend.schemas import (
    OrderChannel,
    OrderCreate,
    OrderDetail,
    OrderListItem,
    OrderStatus,
    OrderStatusUpdate,
)
from backend.services import orders as orders_service
from backend.services.orders import ClientNotFoundError, OrderNotFoundError

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.get("", response_model=list[OrderListItem])
def list_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    channel: OrderChannel | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[OrderListItem]:
    return orders_service.list_orders(
        status_filter=status_filter,
        channel=channel,
        search=search,
    )


@router.get("/{order_id}", response_model=OrderDetail)
def get_order(order_id: int) -> OrderDetail:
    try:
        return orders_service.get_order(order_id)
    except OrderNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


@router.post("", response_model=OrderDetail, status_code=status.HTTP_201_CREATED)
def create_order(payload: OrderCreate) -> OrderDetail:
    try:
        return orders_service.create_order(payload)
    except ClientNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc


@router.patch("/{order_id}/status", response_model=OrderDetail)
def update_order_status(order_id: int, payload: OrderStatusUpdate) -> OrderDetail:
    try:
        return orders_service.update_order_status(order_id, payload)
    except OrderNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
