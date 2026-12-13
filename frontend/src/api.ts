import type {
  AiParseResponse,
  AnalyticsSummary,
  HealthResponse,
  OrderChannel,
  OrderCreatePayload,
  OrderDetail,
  OrderListItem,
  OrderStatus,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE?.trim() || "/api").replace(/\/+$/, "");

export interface OrderFilters {
  status?: OrderStatus;
  channel?: OrderChannel;
  search?: string;
}

export interface UpdateOrderStatusPayload {
  status: OrderStatus;
  comment?: string | null;
}

export interface ParseAiMessagePayload {
  message: string;
  channel: OrderChannel;
}

async function extractErrorMessage(response: Response): Promise<string> {
  const fallback = `Ошибка запроса (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`;
  try {
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null && "detail" in data) {
      const detail = (data as { detail: unknown }).detail;
      if (typeof detail === "string" && detail.trim()) {
        return detail;
      }
      if (Array.isArray(detail)) {
        const messages = detail
          .map((item: unknown) => {
            if (typeof item === "string") return item;
            if (typeof item === "object" && item !== null && "msg" in item) {
              const msg = (item as { msg: unknown }).msg;
              return typeof msg === "string" ? msg : null;
            }
            return null;
          })
          .filter((msg): msg is string => msg !== null);
        if (messages.length > 0) {
          return messages.join("; ");
        }
      }
    }
  } catch {
    // Non-JSON response body
  }
  return fallback;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }

  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export async function fetchOrders(filters?: OrderFilters): Promise<OrderListItem[]> {
  const params = new URLSearchParams();
  if (filters?.status) {
    params.set("status", filters.status);
  }
  if (filters?.channel) {
    params.set("channel", filters.channel);
  }
  if (filters?.search && filters.search.trim().length > 0) {
    params.set("search", filters.search.trim());
  }

  const query = params.toString();
  return requestJson<OrderListItem[]>(`/orders${query ? `?${query}` : ""}`);
}

export async function fetchOrderDetail(orderId: number): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/orders/${orderId}`);
}

export async function createOrder(payload: OrderCreatePayload): Promise<OrderDetail> {
  return requestJson<OrderDetail>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateOrderStatus(
  orderId: number,
  payload: UpdateOrderStatusPayload
): Promise<OrderDetail> {
  return requestJson<OrderDetail>(`/orders/${orderId}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchAnalyticsSummary(): Promise<AnalyticsSummary> {
  return requestJson<AnalyticsSummary>("/analytics/summary");
}

export async function parseAiMessage(
  payload: ParseAiMessagePayload
): Promise<AiParseResponse> {
  return requestJson<AiParseResponse>("/ai/parse", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
