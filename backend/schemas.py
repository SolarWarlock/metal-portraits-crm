"""Все Pydantic v2 схемы запросов и ответов Mini-CRM (строго по SPEC.md)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

OrderChannel = Literal["Telegram", "WhatsApp", "сайт", "VK"]

OrderStatus = Literal[
    "Новая заявка",
    "Ждём фото",
    "Макет на согласовании",
    "Оплачен",
    "В производстве",
    "Отправлен",
    "Получен",
    "Отменён",
]

AiIntent = Literal[
    "new_order",
    "existing_order_inquiry",
    "price_question",
    "other",
]

ORDER_CHANNELS: tuple[OrderChannel, ...] = ("Telegram", "WhatsApp", "сайт", "VK")
ORDER_STATUSES: tuple[OrderStatus, ...] = (
    "Новая заявка",
    "Ждём фото",
    "Макет на согласовании",
    "Оплачен",
    "В производстве",
    "Отправлен",
    "Получен",
    "Отменён",
)
FINAL_STATUSES: tuple[OrderStatus, ...] = ("Получен", "Отменён")


# ---------------------------------------------------------------------------
# 5.1. Healthcheck
# ---------------------------------------------------------------------------
class HealthResponse(BaseModel):
    status: Literal["ok", "error"]
    db: Literal["connected", "disconnected"]


# ---------------------------------------------------------------------------
# 5.2. Клиенты, изделия, история статусов и заказы
# ---------------------------------------------------------------------------
class ClientCreate(BaseModel):
    name: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    contact_handle: str | None = Field(default=None, max_length=100)


class ClientRead(BaseModel):
    id: int
    name: str | None = None
    phone: str | None = None
    contact_handle: str | None = None


class OrderItemCreate(BaseModel):
    size: str | None = Field(default=None, max_length=50)
    people_count: int | None = Field(default=None, ge=0)
    has_pets: bool = False
    has_frame: bool = False
    is_gift: bool = False
    description: str | None = None
    price: float | None = Field(default=None, ge=0)


class OrderItemRead(BaseModel):
    id: int
    size: str | None = None
    people_count: int | None = None
    has_pets: bool = False
    has_frame: bool = False
    is_gift: bool = False
    description: str | None = None
    price: float | None = None


class StatusHistoryRead(BaseModel):
    id: int
    from_status: OrderStatus | None = None
    to_status: OrderStatus
    comment: str | None = None
    changed_at: datetime


class OrderCreate(BaseModel):
    """Тело POST /api/orders. Стартовый статус задаётся бэкендом жёстко («Новая заявка»)."""

    model_config = ConfigDict(extra="ignore")

    channel: OrderChannel
    client_id: int | None = None
    client: ClientCreate | None = None
    deadline_text: str | None = Field(default=None, max_length=100)
    budget: float | None = Field(default=None, ge=0)
    summary: str | None = None
    raw_message: str | None = None
    photo_url: str | None = None
    items: list[OrderItemCreate] = Field(default_factory=list)


class OrderStatusUpdate(BaseModel):
    status: OrderStatus
    comment: str | None = None


class OrderListItem(BaseModel):
    id: int
    client_name: str | None = None
    client_phone: str | None = None
    channel: OrderChannel
    status: OrderStatus
    items_count: int
    total_amount: float
    deadline_text: str | None = None
    created_at: datetime
    updated_at: datetime


class OrderDetail(BaseModel):
    id: int
    channel: OrderChannel
    status: OrderStatus
    deadline_text: str | None = None
    budget: float | None = None
    summary: str | None = None
    raw_message: str | None = None
    photo_url: str | None = None
    total_amount: float
    created_at: datetime
    updated_at: datetime
    client: ClientRead
    items: list[OrderItemRead] = Field(default_factory=list)
    status_history: list[StatusHistoryRead] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 5.3. Аналитика
# ---------------------------------------------------------------------------
class MonthlyRevenueItem(BaseModel):
    month: str
    orders_count: int
    revenue: float


class StatusFunnelItem(BaseModel):
    status: OrderStatus
    step_order: int
    orders_count: int


class ChannelMetricItem(BaseModel):
    channel: OrderChannel
    total_orders: int
    paid_orders: int
    conversion_rate_pct: float
    avg_check: float


class AvgPaymentToShipping(BaseModel):
    avg_days: float | None = None
    sample_size: int = 0


class StuckOrderItem(BaseModel):
    order_id: int
    client_name: str | None = None
    channel: OrderChannel
    status: OrderStatus
    status_since: datetime
    days_in_status: float
    total_amount: float


class AnalyticsSummary(BaseModel):
    monthly_revenue: list[MonthlyRevenueItem] = Field(default_factory=list)
    status_funnel: list[StatusFunnelItem] = Field(default_factory=list)
    channel_metrics: list[ChannelMetricItem] = Field(default_factory=list)
    avg_payment_to_shipping: AvgPaymentToShipping = Field(default_factory=AvgPaymentToShipping)
    stuck_orders: list[StuckOrderItem] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 5.4. ИИ-разбор переписки (БЕЗ полей status и discount!)
# ---------------------------------------------------------------------------
class AiParseRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    channel: OrderChannel = "Telegram"


class AiParsedClient(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = None
    phone: str | None = None
    contact_handle: str | None = None


class AiParsedItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    size: str | None = None
    people_count: int | None = Field(default=None, ge=0)
    has_pets: bool = False
    has_frame: bool = False
    is_gift: bool = False
    description: str | None = None
    price: float | None = Field(default=None, ge=0)


class ExistingOrderSnapshot(BaseModel):
    id: int
    status: OrderStatus
    updated_at: datetime
    deadline_text: str | None = None
    budget: float | None = None
    items_count: int = 0


class AiLlmOutput(BaseModel):
    """Схема структурированного ответа LLM.

    КРИТИЧНО (AGENTS.md §3.3): поля `status` и `discount` физически запрещены
    для защиты от prompt injection.
    """

    model_config = ConfigDict(extra="ignore")

    intent: AiIntent
    existing_order_id: int | None = None
    summary: str | None = None
    client: AiParsedClient = Field(default_factory=AiParsedClient)
    items: list[AiParsedItem] = Field(default_factory=list)
    deadline_text: str | None = None
    budget: float | None = Field(default=None, ge=0)
    missing_info: list[str] = Field(default_factory=list)
    questions_for_client: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class AiParseResponse(AiLlmOutput):
    """Ответ эндпоинта POST /api/ai/parse (дополнен read-only снимком заказа, если найден)."""

    existing_order_snapshot: ExistingOrderSnapshot | None = None
