import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Clock,
  FileEdit,
  Filter,
  Package,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { fetchOrders } from "../api";
import type { OrderChannel, OrderListItem, OrderStatus } from "../types";
import {
  CHANNEL_BADGE_STYLES,
  ORDER_CHANNELS,
  ORDER_STATUSES,
  STATUS_BADGE_STYLES,
  formatCurrency,
  formatDateTime,
  getErrorMessage,
} from "../utils";

interface OrdersListProps {
  refreshKey: number;
  onSelectOrder: (orderId: number) => void;
  onCreateOrder: () => void;
}

export default function OrdersList({
  refreshKey,
  onSelectOrder,
  onCreateOrder,
}: OrdersListProps) {
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  const [channelFilter, setChannelFilter] = useState<OrderChannel | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const requestIdRef = useRef(0);

  const loadOrders = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrders({
        status: statusFilter || undefined,
        channel: channelFilter || undefined,
        search: debouncedSearch || undefined,
      });
      if (requestId !== requestIdRef.current) return;
      setOrders(data);
    } catch (err: unknown) {
      if (requestId !== requestIdRef.current) return;
      setError(getErrorMessage(err));
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [statusFilter, channelFilter, debouncedSearch]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, refreshKey]);

  const hasActiveFilters = Boolean(statusFilter || channelFilter || searchInput.trim());

  const stats = useMemo(() => {
    const draftsCount = orders.filter((item) => item.items_count === 0).length;
    const totalSum = orders.reduce((acc, item) => acc + (item.total_amount || 0), 0);
    return {
      total: orders.length,
      draftsCount,
      totalSum,
    };
  }, [orders]);

  const resetFilters = () => {
    setStatusFilter("");
    setChannelFilter("");
    setSearchInput("");
    setDebouncedSearch("");
  };

  return (
    <section className="space-y-6">
      {/* Page heading & quick summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-aura-mist">
            Управление заказами
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-light tracking-wide text-white">
            Реестр металлических портретов
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="aura-subpanel px-3.5 py-2 flex items-center gap-2">
            <span className="text-aura-mist">Найдено:</span>
            <span className="font-semibold text-white">{stats.total}</span>
          </div>
          <div className="aura-subpanel px-3.5 py-2 flex items-center gap-2">
            <span className="text-aura-mist">Черновиков:</span>
            <span className="font-semibold text-amber-200">{stats.draftsCount}</span>
          </div>
          <div className="aura-subpanel px-3.5 py-2 flex items-center gap-2">
            <span className="text-aura-mist">Сумма выборки:</span>
            <span className="font-semibold text-emerald-200">
              {formatCurrency(stats.totalSum)}
            </span>
          </div>
        </div>
      </div>

      {/* Filters bar */}
      <div className="aura-panel p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Search */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-aura-mist absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Поиск по № заказа, клиенту, телефону, описанию…"
              aria-label="Поиск заказов"
              className="aura-input pl-10 pr-9"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Очистить поиск"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-aura-mist hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Status filter */}
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | "")}
              aria-label="Фильтр по статусу"
              className="aura-select w-full"
            >
              <option value="">Все статусы</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* Channel filter */}
          <div className="md:col-span-2">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as OrderChannel | "")}
              aria-label="Фильтр по каналу"
              className="aura-select w-full"
            >
              <option value="">Все каналы</option>
              {ORDER_CHANNELS.map((channel) => (
                <option key={channel} value={channel}>
                  {channel}
                </option>
              ))}
            </select>
          </div>

          {/* Action buttons */}
          <div className="md:col-span-2 flex items-center justify-end gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Сбросить фильтры"
                className="aura-btn-secondary px-3 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>Сброс</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={loading}
              title="Обновить список"
              aria-label="Обновить список заказов"
              className="aura-btn-secondary p-2.5 rounded-xl"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onCreateOrder}
              className="aura-btn-primary px-3.5 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Создать</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="aura-panel border-rose-400/35 bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-rose-200">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-300" />
            <div>
              <p className="text-sm font-medium">Не удалось загрузить заказы</p>
              <p className="text-xs text-rose-200/80 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="aura-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium shrink-0"
          >
            Повторить
          </button>
        </div>
      )}

      {/* Orders table */}
      <div className="aura-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="border-b border-aura-border bg-aura-obsidian/50 text-[11px] uppercase tracking-[0.14em] text-aura-mist">
                <th className="py-3.5 pl-5 pr-3 font-medium">ID</th>
                <th className="py-3.5 px-3 font-medium">Клиент</th>
                <th className="py-3.5 px-3 font-medium">Канал</th>
                <th className="py-3.5 px-3 font-medium">Статус</th>
                <th className="py-3.5 px-3 font-medium">Изделия</th>
                <th className="py-3.5 px-3 font-medium text-right">Сумма</th>
                <th className="py-3.5 px-3 font-medium">Срок</th>
                <th className="py-3.5 pl-3 pr-5 font-medium text-right">
                  Создан / Обновлён
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-aura-border/80 text-sm">
              {loading ? (
                Array.from({ length: 7 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-4 pl-5 pr-3">
                      <div className="h-4 w-12 rounded bg-white/10" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-4 w-32 rounded bg-white/10 mb-1.5" />
                      <div className="h-3 w-24 rounded bg-white/5" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-6 w-20 rounded-full bg-white/10" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-6 w-28 rounded-full bg-white/10" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-5 w-16 rounded bg-white/10" />
                    </td>
                    <td className="py-4 px-3 text-right">
                      <div className="h-4 w-20 rounded bg-white/10 ml-auto" />
                    </td>
                    <td className="py-4 px-3">
                      <div className="h-4 w-24 rounded bg-white/5" />
                    </td>
                    <td className="py-4 pl-3 pr-5 text-right">
                      <div className="h-3.5 w-28 rounded bg-white/10 ml-auto mb-1" />
                      <div className="h-3 w-24 rounded bg-white/5 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 px-6 text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center">
                      <div className="w-12 h-12 rounded-2xl bg-aura-elevated border border-aura-border flex items-center justify-center text-aura-mist mb-3">
                        <Package className="w-6 h-6" />
                      </div>
                      <p className="text-base font-medium text-white">
                        {hasActiveFilters
                          ? "По заданным фильтрам заказы не найдены"
                          : "Список заказов пока пуст"}
                      </p>
                      <p className="mt-1 text-xs text-aura-mist">
                        {hasActiveFilters
                          ? "Попробуйте изменить условия поиска или сбросить активные фильтры."
                          : "Создайте первый заказ вручную или разберите сообщение клиента во вкладке «ИИ-разбор»."}
                      </p>
                      <div className="mt-4 flex items-center gap-2">
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="aura-btn-secondary px-4 py-2 rounded-xl text-xs font-medium"
                          >
                            Сбросить фильтры
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onCreateOrder}
                          className="aura-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Новый заказ</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isDraft = order.items_count === 0;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order.id)}
                      className="group cursor-pointer hover:bg-aura-forest/45 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                        <span className="font-mono text-sm font-semibold text-aura-platinum group-hover:text-white">
                          #{order.id}
                        </span>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="font-medium text-aura-ivory">
                          {order.client_name ? (
                            order.client_name
                          ) : (
                            <span className="italic text-aura-mist/80 font-normal">
                              Не указан
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-aura-mist mt-0.5">
                          {order.client_phone ?? "Телефон не указан"}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${CHANNEL_BADGE_STYLES[order.channel]}`}
                        >
                          {order.channel}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_BADGE_STYLES[order.status]}`}
                        >
                          {order.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isDraft ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-200 border border-amber-400/30">
                            <FileEdit className="w-3.5 h-3.5" />
                            <span>Черновик (0)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-aura-platinum">
                            <Package className="w-3.5 h-3.5 text-aura-mist" />
                            <span>{order.items_count} шт.</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-right font-medium tabular-nums">
                        {order.total_amount > 0 ? (
                          <span className="text-white">
                            {formatCurrency(order.total_amount)}
                          </span>
                        ) : (
                          <span className="text-aura-mist/70">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 max-w-[170px]">
                        {order.deadline_text ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-aura-platinum truncate max-w-full">
                            <Clock className="w-3.5 h-3.5 text-aura-mist shrink-0" />
                            <span className="truncate">{order.deadline_text}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-aura-mist/60">—</span>
                        )}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 whitespace-nowrap text-right text-xs tabular-nums">
                        <div className="text-aura-platinum">
                          {formatDateTime(order.created_at)}
                        </div>
                        <div className="text-aura-mist/75 mt-0.5">
                          обн. {formatDateTime(order.updated_at)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
