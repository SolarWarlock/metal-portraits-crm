import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchAnalyticsSummary } from "../api";
import type { AnalyticsSummary, OrderStatus } from "../types";
import {
  CHANNEL_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getErrorMessage,
} from "../utils";

interface AnalyticsViewProps {
  refreshKey: number;
  onOpenOrder: (orderId: number) => void;
}

interface MonthlyChartDatum {
  month: string;
  label: string;
  revenue: number;
  orders_count: number;
}

interface TooltipEntry<T> {
  payload?: T;
}

interface CustomTooltipProps<T> {
  active?: boolean;
  payload?: TooltipEntry<T>[];
}

function RevenueTooltip({ active, payload }: CustomTooltipProps<MonthlyChartDatum>) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-aura-border-strong bg-aura-obsidian/95 px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      <p className="font-semibold text-white">
        {item.label} <span className="text-aura-mist font-normal">({item.month})</span>
      </p>
      <p className="text-emerald-300 font-semibold tabular-nums">
        Выручка: {formatCurrency(item.revenue)}
      </p>
      <p className="text-aura-platinum tabular-nums">
        Оплачено заказов: {item.orders_count}
      </p>
    </div>
  );
}

interface FunnelChartDatum {
  status: OrderStatus;
  step_order: number;
  orders_count: number;
}

function FunnelTooltip({ active, payload }: CustomTooltipProps<FunnelChartDatum>) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-aura-border-strong bg-aura-obsidian/95 px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      <p className="font-semibold text-white">{item.status}</p>
      <p className="text-emerald-300 tabular-nums">
        Дошли до этапа: <strong>{item.orders_count}</strong> заказов
      </p>
    </div>
  );
}

const FUNNEL_STATUS_COLORS: Record<OrderStatus, string> = {
  "Новая заявка": "#60a5fa",
  "Ждём фото": "#fbbf24",
  "Макет на согласовании": "#a78bfa",
  Оплачен: "#34d399",
  "В производстве": "#2dd4bf",
  Отправлен: "#38bdf8",
  Получен: "#a3e635",
  Отменён: "#fb7185",
};

export default function AnalyticsView({
  refreshKey,
  onOpenOrder,
}: AnalyticsViewProps) {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await fetchAnalyticsSummary();
      setData(summary);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, refreshKey]);

  const kpis = useMemo(() => {
    if (!data) {
      return {
        totalRevenue: 0,
        paidOrders: 0,
        totalOrders: 0,
        conversionPct: 0,
        stuckCount: 0,
      };
    }
    const totalRevenue = data.monthly_revenue.reduce(
      (sum, row) => sum + (Number(row.revenue) || 0),
      0
    );
    const paidOrders = data.monthly_revenue.reduce(
      (sum, row) => sum + (Number(row.orders_count) || 0),
      0
    );
    const totalOrders = data.channel_metrics.reduce(
      (sum, row) => sum + (Number(row.total_orders) || 0),
      0
    );
    const paidFromChannels = data.channel_metrics.reduce(
      (sum, row) => sum + (Number(row.paid_orders) || 0),
      0
    );
    const conversionPct =
      totalOrders > 0 ? (paidFromChannels / totalOrders) * 100 : 0;

    return {
      totalRevenue,
      paidOrders,
      totalOrders,
      conversionPct,
      stuckCount: data.stuck_orders.length,
    };
  }, [data]);

  const monthlyChartData = useMemo<MonthlyChartDatum[]>(() => {
    if (!data) return [];
    return [...data.monthly_revenue]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        month: row.month,
        label: formatMonthLabel(row.month),
        revenue: Number(row.revenue) || 0,
        orders_count: Number(row.orders_count) || 0,
      }));
  }, [data]);

  const funnelChartData = useMemo<FunnelChartDatum[]>(() => {
    if (!data) return [];
    return [...data.status_funnel]
      .sort((a, b) => a.step_order - b.step_order)
      .map((row) => ({
        status: row.status,
        step_order: row.step_order,
        orders_count: Number(row.orders_count) || 0,
      }));
  }, [data]);

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-aura-mist">
            Чистая SQL-аналитика
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-light tracking-wide text-white">
            Дашборд мастерской AURA
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics()}
          disabled={loading}
          className="aura-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Обновить данные</span>
        </button>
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
              <p className="text-sm font-medium">Не удалось загрузить аналитику</p>
              <p className="text-xs text-rose-200/80 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="aura-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium shrink-0"
          >
            Повторить
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !data ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aura-panel p-5 h-28 bg-aura-surface/70" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="aura-panel p-5 h-80 bg-aura-surface/70" />
            <div className="aura-panel p-5 h-80 bg-aura-surface/70" />
          </div>
        </div>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Revenue */}
            <div className="aura-panel p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.16em] text-aura-mist">
                  Выручка (оплаченные)
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300">
                  <Banknote className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-2xl font-semibold text-white tabular-nums">
                  {formatCurrency(kpis.totalRevenue)}
                </p>
                <p className="text-xs text-aura-mist mt-1">
                  За {monthlyChartData.length} мес. без учёта отменённых
                </p>
              </div>
            </div>

            {/* Paid orders */}
            <div className="aura-panel p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.16em] text-aura-mist">
                  Оплаченные заказы
                </span>
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-300">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-2xl font-semibold text-white tabular-nums">
                  {kpis.paidOrders}
                </p>
                <p className="text-xs text-aura-mist mt-1 tabular-nums">
                  Конверсия: {kpis.conversionPct.toFixed(1)}% из {kpis.totalOrders} заявок
                </p>
              </div>
            </div>

            {/* Avg payment to shipping */}
            <div className="aura-panel p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.16em] text-aura-mist">
                  Оплата → Отправка
                </span>
                <div className="w-8 h-8 rounded-xl bg-teal-500/15 border border-teal-400/25 flex items-center justify-center text-teal-300">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-2xl font-semibold text-white tabular-nums">
                  {data.avg_payment_to_shipping.avg_days !== null
                    ? `${Number(data.avg_payment_to_shipping.avg_days).toFixed(1)} дн.`
                    : "Нет данных"}
                </p>
                <p className="text-xs text-aura-mist mt-1 tabular-nums">
                  Выборка: {data.avg_payment_to_shipping.sample_size} отправл. заказов
                </p>
              </div>
            </div>

            {/* Stuck orders */}
            <div
              className={`aura-panel p-5 flex flex-col justify-between gap-3 ${
                kpis.stuckCount > 0 ? "border-amber-400/35" : ""
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.16em] text-aura-mist">
                  Зависшие (&gt;5 дней)
                </span>
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center ${
                    kpis.stuckCount > 0
                      ? "bg-amber-500/15 border-amber-400/30 text-amber-300"
                      : "bg-emerald-500/15 border-emerald-400/25 text-emerald-300"
                  }`}
                >
                  {kpis.stuckCount > 0 ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </div>
              </div>
              <div>
                <p
                  className={`text-2xl font-semibold tabular-nums ${
                    kpis.stuckCount > 0 ? "text-amber-200" : "text-emerald-200"
                  }`}
                >
                  {kpis.stuckCount}
                </p>
                <p className="text-xs text-aura-mist mt-1">
                  Активные статусы без «Получен» и «Отменён»
                </p>
              </div>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Monthly Revenue Chart */}
            <div className="aura-panel p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-300" />
                    <span>Выручка по месяцам</span>
                  </h2>
                  <p className="text-xs text-aura-mist mt-0.5">
                    По дате первого перехода в статус «Оплачен»
                  </p>
                </div>
              </div>

              {monthlyChartData.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs text-aura-mist">
                  Недостаточно данных по оплаченным заказам
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={monthlyChartData}
                      margin={{ top: 10, right: 12, left: 4, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="auraRevenueFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#34d399" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(196, 224, 211, 0.1)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#8FA99E", fontSize: 12 }}
                        axisLine={{ stroke: "rgba(196, 224, 211, 0.14)" }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "#8FA99E", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={64}
                        tickFormatter={(val: number) =>
                          val >= 1000 ? `${Math.round(val / 1000)}к ₽` : `${val} ₽`
                        }
                      />
                      <Tooltip content={<RevenueTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#34d399"
                        strokeWidth={2.5}
                        fill="url(#auraRevenueFill)"
                        activeDot={{ r: 5, fill: "#D8E5DF", stroke: "#34d399" }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Status Funnel Chart */}
            <div className="aura-panel p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Воронка статусов заказов
                </h2>
                <p className="text-xs text-aura-mist mt-0.5">
                  Уникальные заказы, прошедшие каждый этап по истории статусов
                </p>
              </div>

              {funnelChartData.length === 0 ? (
                <div className="h-72 flex items-center justify-center text-xs text-aura-mist">
                  Данные по воронке отсутствуют
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={funnelChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="rgba(196, 224, 211, 0.1)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        tick={{ fill: "#8FA99E", fontSize: 11 }}
                        axisLine={{ stroke: "rgba(196, 224, 211, 0.14)" }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="status"
                        width={156}
                        tick={{ fill: "#D8E5DF", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<FunnelTooltip />}
                        cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      />
                      <Bar dataKey="orders_count" radius={[0, 6, 6, 0]} barSize={18}>
                        {funnelChartData.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={FUNNEL_STATUS_COLORS[entry.status]}
                            fillOpacity={0.85}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Channel Metrics Table */}
          <div className="aura-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-aura-border">
              <h2 className="text-sm font-semibold text-white">
                Конверсия и средний чек по каналам
              </h2>
              <p className="text-xs text-aura-mist mt-0.5">
                Оплаченными считаются заказы, дошедшие до «Оплачен» и не перешедшие в
                «Отменён»
              </p>
            </div>

            {data.channel_metrics.length === 0 ? (
              <div className="p-8 text-center text-xs text-aura-mist">
                Нет данных по каналам
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-aura-border bg-aura-obsidian/50 text-[11px] uppercase tracking-[0.14em] text-aura-mist">
                      <th className="py-3 pl-5 pr-3 font-medium">Канал</th>
                      <th className="py-3 px-3 font-medium text-right">Всего заявок</th>
                      <th className="py-3 px-3 font-medium text-right">Оплачено</th>
                      <th className="py-3 px-3 font-medium">Конверсия в оплату</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right">
                        Средний чек
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-aura-border/80 text-sm">
                    {data.channel_metrics.map((row) => {
                      const pct = Math.min(
                        100,
                        Math.max(0, Number(row.conversion_rate_pct) || 0)
                      );
                      return (
                        <tr
                          key={row.channel}
                          className="hover:bg-aura-forest/35 transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-3">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${CHANNEL_BADGE_STYLES[row.channel]}`}
                            >
                              {row.channel}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right text-aura-platinum tabular-nums">
                            {row.total_orders}
                          </td>
                          <td className="py-3.5 px-3 text-right text-white font-medium tabular-nums">
                            {row.paid_orders}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-3 max-w-[240px]">
                              <div className="flex-1 h-2 rounded-full bg-aura-obsidian overflow-hidden border border-aura-border">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-xs font-medium text-emerald-200 tabular-nums w-12 text-right">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right font-semibold text-white tabular-nums">
                            {formatCurrency(row.avg_check)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Stuck Orders Table (> 5 days) */}
          <div className="aura-panel overflow-hidden">
            <div className="px-5 py-4 border-b border-aura-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  <span>Зависшие заказы (&gt;5 дней в одном статусе)</span>
                </h2>
                <p className="text-xs text-aura-mist mt-0.5">
                  Нажмите на любую строку, чтобы открыть карточку заказа и сменить статус
                </p>
              </div>
              <span className="text-xs font-medium text-amber-200 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 rounded-full">
                Всего: {data.stuck_orders.length}
              </span>
            </div>

            {data.stuck_orders.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
                <p className="text-sm font-medium text-white">
                  Зависших заказов нет
                </p>
                <p className="text-xs text-aura-mist">
                  Все активные заказы обновлялись в последние 5 дней.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-aura-border bg-aura-obsidian/50 text-[11px] uppercase tracking-[0.14em] text-aura-mist">
                      <th className="py-3 pl-5 pr-3 font-medium">Заказ</th>
                      <th className="py-3 px-3 font-medium">Клиент</th>
                      <th className="py-3 px-3 font-medium">Канал</th>
                      <th className="py-3 px-3 font-medium">Текущий статус</th>
                      <th className="py-3 px-3 font-medium">В статусе с</th>
                      <th className="py-3 px-3 font-medium text-right">Дней без движения</th>
                      <th className="py-3 px-3 font-medium text-right">Сумма</th>
                      <th className="py-3 pl-3 pr-5 font-medium text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-aura-border/80 text-sm">
                    {data.stuck_orders.map((order) => (
                      <tr
                        key={order.order_id}
                        onClick={() => onOpenOrder(order.order_id)}
                        className="group cursor-pointer hover:bg-aura-forest/45 transition-colors"
                      >
                        <td className="py-3.5 pl-5 pr-3 font-mono font-semibold text-aura-platinum group-hover:text-white">
                          #{order.order_id}
                        </td>
                        <td className="py-3.5 px-3 text-aura-ivory">
                          {order.client_name ?? (
                            <span className="italic text-aura-mist/80">Не указан</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${CHANNEL_BADGE_STYLES[order.channel]}`}
                          >
                            {order.channel}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE_STYLES[order.status]}`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-aura-mist tabular-nums">
                          {formatShortDate(order.status_since)}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                              Number(order.days_in_status) >= 14
                                ? "bg-rose-500/15 text-rose-200 border-rose-400/35"
                                : "bg-amber-500/15 text-amber-200 border-amber-400/30"
                            }`}
                          >
                            {Number(order.days_in_status).toFixed(1)} дн.
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right font-medium text-white tabular-nums">
                          {order.total_amount > 0
                            ? formatCurrency(order.total_amount)
                            : "—"}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right text-aura-mist group-hover:text-emerald-300">
                          <ExternalLink className="w-4 h-4 inline-block" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
