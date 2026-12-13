import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  FileEdit,
  Frame,
  Gift,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Package,
  PawPrint,
  Phone,
  Send,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { fetchOrderDetail, updateOrderStatus } from "../api";
import type { OrderDetail, OrderStatus } from "../types";
import {
  CHANNEL_BADGE_STYLES,
  ORDER_STATUSES,
  STATUS_BADGE_STYLES,
  formatCurrency,
  formatDateTime,
  getErrorMessage,
} from "../utils";

interface OrderModalProps {
  orderId: number;
  onClose: () => void;
  onOrderUpdated: (order: OrderDetail) => void;
}

export default function OrderModal({
  orderId,
  onClose,
  onOrderUpdated,
}: OrderModalProps) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState<OrderStatus>("Новая заявка");
  const [comment, setComment] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const loadOrder = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchOrderDetail(orderId);
      if (requestId !== requestIdRef.current) return;
      setOrder(detail);
      setNextStatus(detail.status);
    } catch (err: unknown) {
      if (requestId !== requestIdRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleStatusSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;

    setSavingStatus(true);
    setStatusError(null);
    try {
      const updated = await updateOrderStatus(order.id, {
        status: nextStatus,
        comment: comment.trim() ? comment.trim() : null,
      });
      setOrder(updated);
      setNextStatus(updated.status);
      setComment("");
      onOrderUpdated(updated);
    } catch (err: unknown) {
      setStatusError(getErrorMessage(err));
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] aura-panel border-aura-border-strong bg-aura-surface flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-aura-border bg-aura-obsidian/70 flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h2
              id="order-modal-title"
              className="text-lg sm:text-xl font-semibold text-white font-mono"
            >
              Заказ #{orderId}
            </h2>
            {order && (
              <>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE_STYLES[order.status]}`}
                >
                  {order.status}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${CHANNEL_BADGE_STYLES[order.channel]}`}
                >
                  {order.channel}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть карточку заказа"
            className="p-2 rounded-xl text-aura-mist hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-aura-mist">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-300" />
              <span className="text-sm">Загрузка карточки заказа…</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-400/35 bg-rose-950/30 p-5 flex flex-col items-center text-center gap-3">
              <AlertCircle className="w-8 h-8 text-rose-300" />
              <div>
                <p className="text-sm font-medium text-rose-100">
                  Не удалось загрузить заказ #{orderId}
                </p>
                <p className="text-xs text-rose-200/80 mt-1">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadOrder()}
                className="aura-btn-secondary px-4 py-2 rounded-xl text-xs font-medium"
              >
                Попробовать снова
              </button>
            </div>
          ) : order ? (
            <>
              {/* Client & Order meta grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client info */}
                <div className="aura-subpanel p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                    <User className="w-3.5 h-3.5" />
                    <span>Клиент</span>
                  </div>
                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist">Имя</dt>
                      <dd className="text-white font-medium text-right">
                        {order.client.name ?? (
                          <span className="aura-null-pill">Не указано</span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" />
                        Телефон
                      </dt>
                      <dd className="text-aura-ivory text-right">
                        {order.client.phone ?? (
                          <span className="aura-null-pill">Не указан</span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5" />
                        Ник / контакт
                      </dt>
                      <dd className="text-aura-ivory text-right">
                        {order.client.contact_handle ?? (
                          <span className="aura-null-pill">Не указан</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Order params */}
                <div className="aura-subpanel p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Параметры заказа</span>
                  </div>
                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Срок
                      </dt>
                      <dd className="text-white text-right">
                        {order.deadline_text ?? (
                          <span className="aura-null-pill">Не указан</span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5" />
                        Бюджет клиента
                      </dt>
                      <dd className="text-white text-right tabular-nums">
                        {order.budget !== null ? (
                          formatCurrency(order.budget)
                        ) : (
                          <span className="aura-null-pill">Не указан</span>
                        )}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-aura-mist">Создан / обновлён</dt>
                      <dd className="text-xs text-aura-platinum text-right tabular-nums">
                        {formatDateTime(order.created_at)}
                        <span className="text-aura-mist"> · </span>
                        {formatDateTime(order.updated_at)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Summary, photo_url, raw_message */}
              {(order.summary || order.photo_url || order.raw_message) && (
                <div className="aura-subpanel p-4 space-y-3">
                  {order.summary && (
                    <div>
                      <p className="text-xs uppercase tracking-[0.16em] text-aura-mist mb-1">
                        Краткое описание
                      </p>
                      <p className="text-sm text-white leading-relaxed">
                        {order.summary}
                      </p>
                    </div>
                  )}

                  {order.photo_url && (
                    <div className="pt-2 border-t border-aura-border/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-aura-mist">
                        <ImageIcon className="w-4 h-4 text-emerald-300" />
                        <span>Ссылка на фото:</span>
                      </div>
                      <a
                        href={order.photo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 underline underline-offset-2 break-all"
                      >
                        <span>{order.photo_url}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}

                  {order.raw_message && (
                    <div className="pt-2 border-t border-aura-border/60">
                      <p className="text-xs uppercase tracking-[0.16em] text-aura-mist flex items-center gap-1.5 mb-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Исходное сообщение клиента</span>
                      </p>
                      <blockquote className="rounded-xl bg-aura-obsidian/70 border border-aura-border px-3.5 py-2.5 text-sm text-aura-platinum whitespace-pre-wrap leading-relaxed">
                        {order.raw_message}
                      </blockquote>
                    </div>
                  )}
                </div>
              )}

              {/* Items */}
              <div className="aura-subpanel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                    <Package className="w-4 h-4" />
                    <span>Изделия ({order.items.length})</span>
                  </div>
                  <div className="text-sm font-semibold text-emerald-200 tabular-nums">
                    Итого: {formatCurrency(order.total_amount)}
                  </div>
                </div>

                {order.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-amber-400/35 bg-amber-500/5 p-4 flex items-center gap-3 text-amber-200">
                    <FileEdit className="w-5 h-5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium">Черновик без изделий</p>
                      <p className="text-xs text-amber-200/75 mt-0.5">
                        Позиции портретов ещё не уточнены и не добавлены в заказ.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {order.items.map((item, idx) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-aura-border bg-aura-obsidian/65 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-aura-mist">
                              #{idx + 1}
                            </span>
                            <span className="text-sm font-medium text-white">
                              Размер:{" "}
                              {item.size ? (
                                <span className="text-emerald-200">{item.size}</span>
                              ) : (
                                <span className="aura-null-pill">Не указан</span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-aura-platinum bg-white/5 border border-aura-border px-2 py-0.5 rounded-md">
                              <Users className="w-3 h-3 text-aura-mist" />
                              {item.people_count !== null
                                ? `Людей: ${item.people_count}`
                                : "Люди: не указано"}
                            </span>
                            {item.has_pets && (
                              <span className="inline-flex items-center gap-1 text-xs text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded-md">
                                <PawPrint className="w-3 h-3" />
                                <span>Есть питомцы</span>
                              </span>
                            )}
                            {item.has_frame && (
                              <span className="inline-flex items-center gap-1 text-xs text-sky-200 bg-sky-500/15 border border-sky-400/30 px-2 py-0.5 rounded-md">
                                <Frame className="w-3 h-3" />
                                <span>С рамой</span>
                              </span>
                            )}
                            {item.is_gift && (
                              <span className="inline-flex items-center gap-1 text-xs text-fuchsia-200 bg-fuchsia-500/15 border border-fuchsia-400/30 px-2 py-0.5 rounded-md">
                                <Gift className="w-3 h-3" />
                                <span>Подарок</span>
                              </span>
                            )}
                          </div>
                          {item.description && (
                            <p className="text-xs text-aura-mist leading-relaxed">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="sm:text-right shrink-0">
                          {item.price !== null ? (
                            <span className="text-sm font-semibold text-white tabular-nums">
                              {formatCurrency(item.price)}
                            </span>
                          ) : (
                            <span className="aura-null-pill">Цена не указана</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Change Status Form */}
              <form
                onSubmit={(e) => void handleStatusSubmit(e)}
                className="rounded-2xl border border-emerald-400/25 bg-aura-forest/35 p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">
                    Сменить статус заказа
                  </h3>
                  <span className="text-xs text-aura-mist">
                    Переход в «Отменён» доступен с любого этапа
                  </span>
                </div>

                {statusError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                    <span>{statusError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="order-next-status"
                      className="block text-[11px] uppercase tracking-wider text-aura-mist mb-1"
                    >
                      Новый статус
                    </label>
                    <select
                      id="order-next-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                      className="aura-select w-full"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label
                      htmlFor="order-status-comment"
                      className="block text-[11px] uppercase tracking-wider text-aura-mist mb-1"
                    >
                      Комментарий (опционально)
                    </label>
                    <input
                      id="order-status-comment"
                      type="text"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Например: оплата получена, отправлен трек-номер"
                      className="aura-input"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      disabled={savingStatus}
                      className="aura-btn-primary w-full py-2.5 px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2"
                    >
                      {savingStatus ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      <span>Сохранить</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Status history timeline */}
              <div className="aura-subpanel p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                  <History className="w-4 h-4" />
                  <span>История статусов ({order.status_history.length})</span>
                </div>

                {order.status_history.length === 0 ? (
                  <p className="text-xs text-aura-mist">Записей истории пока нет.</p>
                ) : (
                  <ol className="relative border-l border-aura-border ml-2 space-y-4 pl-5">
                    {order.status_history.map((entry) => (
                      <li key={entry.id} className="relative">
                        <span className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-4 ring-aura-surface" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {entry.from_status ? (
                              <>
                                <span
                                  className={`px-2 py-0.5 rounded-full border ${STATUS_BADGE_STYLES[entry.from_status]}`}
                                >
                                  {entry.from_status}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-aura-mist" />
                              </>
                            ) : (
                              <span className="text-aura-mist italic">Создание →</span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full border font-medium ${STATUS_BADGE_STYLES[entry.to_status]}`}
                            >
                              {entry.to_status}
                            </span>
                          </div>
                          <time className="text-xs text-aura-mist tabular-nums">
                            {formatDateTime(entry.changed_at)}
                          </time>
                        </div>
                        {entry.comment && (
                          <p className="mt-1.5 text-xs text-aura-platinum bg-aura-obsidian/55 border border-aura-border/70 rounded-lg px-3 py-1.5">
                            {entry.comment}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
