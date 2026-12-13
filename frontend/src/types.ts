/** TypeScript интерфейсы строго по контрактам SPEC.md (раздел 5). */

export type OrderChannel = "Telegram" | "WhatsApp" | "сайт" | "VK";

export type OrderStatus =
  | "Новая заявка"
  | "Ждём фото"
  | "Макет на согласовании"
  | "Оплачен"
  | "В производстве"
  | "Отправлен"
  | "Получен"
  | "Отменён";

export type AiIntent =
  | "new_order"
  | "existing_order_inquiry"
  | "price_question"
  | "other";

export interface HealthResponse {
  status: "ok" | "error";
  db: "connected" | "disconnected";
}

export interface ClientRead {
  id: number;
  name: string | null;
  phone: string | null;
  contact_handle: string | null;
}

export interface OrderItemRead {
  id: number;
  size: string | null;
  people_count: number | null;
  has_pets: boolean;
  has_frame: boolean;
  is_gift: boolean;
  description: string | null;
  price: number | null;
}

export interface StatusHistoryRead {
  id: number;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  comment: string | null;
  changed_at: string;
}

export interface OrderListItem {
  id: number;
  client_name: string | null;
  client_phone: string | null;
  channel: OrderChannel;
  status: OrderStatus;
  items_count: number;
  total_amount: number;
  deadline_text: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderDetail {
  id: number;
  channel: OrderChannel;
  status: OrderStatus;
  deadline_text: string | null;
  budget: number | null;
  summary: string | null;
  raw_message: string | null;
  photo_url: string | null;
  total_amount: number;
  created_at: string;
  updated_at: string;
  client: ClientRead;
  items: OrderItemRead[];
  status_history: StatusHistoryRead[];
}

export interface OrderItemCreate {
  size?: string | null;
  people_count?: number | null;
  has_pets?: boolean;
  has_frame?: boolean;
  is_gift?: boolean;
  description?: string | null;
  price?: number | null;
}

export interface OrderCreatePayload {
  channel: OrderChannel;
  client_id?: number | null;
  client?: {
    name?: string | null;
    phone?: string | null;
    contact_handle?: string | null;
  };
  deadline_text?: string | null;
  budget?: number | null;
  summary?: string | null;
  raw_message?: string | null;
  photo_url?: string | null;
  items: OrderItemCreate[];
}

export interface MonthlyRevenueItem {
  month: string;
  orders_count: number;
  revenue: number;
}

export interface StatusFunnelItem {
  status: OrderStatus;
  step_order: number;
  orders_count: number;
}

export interface ChannelMetricItem {
  channel: OrderChannel;
  total_orders: number;
  paid_orders: number;
  conversion_rate_pct: number;
  avg_check: number;
}

export interface AvgPaymentToShipping {
  avg_days: number | null;
  sample_size: number;
}

export interface StuckOrderItem {
  order_id: number;
  client_name: string | null;
  channel: OrderChannel;
  status: OrderStatus;
  status_since: string;
  days_in_status: number;
  total_amount: number;
}

export interface AnalyticsSummary {
  monthly_revenue: MonthlyRevenueItem[];
  status_funnel: StatusFunnelItem[];
  channel_metrics: ChannelMetricItem[];
  avg_payment_to_shipping: AvgPaymentToShipping;
  stuck_orders: StuckOrderItem[];
}

export interface AiParsedClient {
  name: string | null;
  phone: string | null;
  contact_handle: string | null;
}

export interface AiParsedItem {
  size: string | null;
  people_count: number | null;
  has_pets: boolean;
  has_frame: boolean;
  is_gift: boolean;
  description: string | null;
  price: number | null;
}

export interface ExistingOrderSnapshot {
  id: number;
  status: OrderStatus;
  updated_at: string;
  deadline_text: string | null;
  budget: number | null;
  items_count: number;
}

export interface AiParseResponse {
  intent: AiIntent;
  existing_order_id: number | null;
  existing_order_snapshot: ExistingOrderSnapshot | null;
  summary: string | null;
  client: AiParsedClient;
  items: AiParsedItem[];
  deadline_text: string | null;
  budget: number | null;
  missing_info: string[];
  questions_for_client: string[];
  warnings: string[];
}
