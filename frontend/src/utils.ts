import type { AiIntent, OrderChannel, OrderStatus } from "./types";

export const ORDER_CHANNELS: readonly OrderChannel[] = [
  "Telegram",
  "WhatsApp",
  "сайт",
  "VK",
];

export const ORDER_STATUSES: readonly OrderStatus[] = [
  "Новая заявка",
  "Ждём фото",
  "Макет на согласовании",
  "Оплачен",
  "В производстве",
  "Отправлен",
  "Получен",
  "Отменён",
];

export const STATUS_BADGE_STYLES: Record<OrderStatus, string> = {
  "Новая заявка":
    "bg-sky-500/15 text-sky-200 border-sky-400/30",
  "Ждём фото":
    "bg-amber-500/15 text-amber-200 border-amber-400/30",
  "Макет на согласовании":
    "bg-violet-500/15 text-violet-200 border-violet-400/30",
  "Оплачен":
    "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
  "В производстве":
    "bg-teal-500/20 text-teal-100 border-teal-400/35",
  "Отправлен":
    "bg-cyan-500/15 text-cyan-200 border-cyan-400/30",
  "Получен":
    "bg-lime-500/15 text-lime-200 border-lime-400/35",
  "Отменён":
    "bg-rose-500/15 text-rose-200 border-rose-400/35",
};

export const CHANNEL_BADGE_STYLES: Record<OrderChannel, string> = {
  Telegram: "bg-sky-500/10 text-sky-200 border-sky-400/25",
  WhatsApp: "bg-emerald-500/10 text-emerald-200 border-emerald-400/25",
  сайт: "bg-aura-platinum/10 text-aura-platinum border-aura-platinum/25",
  VK: "bg-indigo-500/15 text-indigo-200 border-indigo-400/25",
};

export const INTENT_META: Record<
  AiIntent,
  { label: string; description: string; badgeClass: string }
> = {
  new_order: {
    label: "Новая заявка",
    description: "Клиент планирует оформить новый заказ на металлический портрет.",
    badgeClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/35",
  },
  existing_order_inquiry: {
    label: "Обращение по существующему заказу",
    description: "Клиент уточняет статус уже оформленного заказа — не новая заявка.",
    badgeClass: "bg-sky-500/20 text-sky-200 border-sky-400/35",
  },
  price_question: {
    label: "Вопрос о стоимости",
    description: "Клиент интересуется ценами; данных для полноценного заказа пока нет.",
    badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/35",
  },
  other: {
    label: "Прочее обращение",
    description: "Сообщение не относится напрямую к новому заказу или проверке статуса.",
    badgeClass: "bg-zinc-500/20 text-zinc-200 border-zinc-400/30",
  },
};

const rubFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const shortDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return rubFormatter.format(value);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateTimeFormatter.format(date);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return shortDateFormatter.format(date);
}

export function formatMonthLabel(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return ym;
  const date = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat("ru-RU", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "Произошла непредвиденная ошибка";
}
