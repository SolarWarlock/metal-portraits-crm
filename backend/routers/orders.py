"""Заглушка роутера заказов (/api/orders). Бизнес-логика реализуется в Фазе 2 (@orders-analytics)."""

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

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.get("", response_model=list[OrderListItem])
def list_orders(
    status_filter: OrderStatus | None = Query(default=None, alias="status"),
    channel: OrderChannel | None = Query(default=None),
    search: str | None = Query(default=None),
):
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Orders listing will be implemented in Phase 2",
    )


@router.get("/{order_id}", response_model=OrderDetail)
def get_order(order_id: int):
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Order detail will be implemented in Phase 2",
    )


@router.post("", response_model=OrderDetail, status_code=status.HTTP_201_CREATED)
def create_order(payload: OrderCreate):
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Order creation will be implemented in Phase 2",
    )


@router.patch("/{order_id}/status", response_model=OrderDetail)
def update_order_status(order_id: int, payload: OrderStatusUpdate):
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Order status update will be implemented in Phase 2",
    )
