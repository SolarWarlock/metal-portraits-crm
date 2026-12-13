import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { fetchHealth } from "./api";
import type { HealthResponse, OrderDetail } from "./types";
import OrdersList from "./components/OrdersList";
import OrderModal from "./components/OrderModal";
import CreateOrderModal from "./components/CreateOrderModal";
import AiParserPanel from "./components/AiParserPanel";
import AnalyticsView from "./components/AnalyticsView";
import { getErrorMessage } from "./utils";

type ActiveTab = "orders" | "ai" | "analytics";

interface ToastMessage {
  id: number;
  text: string;
  orderId?: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("orders");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const checkHealth = useCallback(async () => {
    try {
      const data = await fetchHealth();
      setHealth(data);
      setHealthError(null);
    } catch (err: unknown) {
      setHealth(null);
      setHealthError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const showToast = useCallback((text: string, orderId?: number) => {
    setToast({ id: Date.now(), text, orderId });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleOrderCreated = useCallback(
    (order: OrderDetail, openCard = true) => {
      setRefreshKey((prev) => prev + 1);
      setIsCreateOpen(false);
      if (openCard) {
        setSelectedOrderId(order.id);
      }
      showToast(`Создан заказ #${order.id} (статус «${order.status}»)`, order.id);
    },
    [showToast]
  );

  const handleOrderUpdated = useCallback(
    (order: OrderDetail) => {
      setRefreshKey((prev) => prev + 1);
      showToast(`Статус заказа #${order.id} обновлён: «${order.status}»`, order.id);
    },
    [showToast]
  );

  return (
    <div className="min-h-screen aura-silk-bg text-aura-ivory flex flex-col">
      {/* Top luxury header */}
      <header className="sticky top-0 z-30 border-b border-aura-border bg-aura-obsidian/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-20 flex items-center justify-between gap-4">
            {/* Brand wordmark inspired by AURA reference */}
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className="flex items-center gap-3.5 text-left group focus:outline-none"
            >
              <div className="flex flex-col">
                <div className="flex items-baseline font-display text-2xl sm:text-[26px] font-light tracking-[0.4em] select-none leading-none">
                  <span className="aura-metallic-text">A</span>
                  <span className="relative inline-block">
                    <span className="aura-metallic-text">U</span>
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1.5 left-1/2 -translate-x-[calc(50%+0.2em)] w-1 h-1 rounded-full bg-aura-platinum/95 shadow-[0_0_6px_rgba(255,255,255,0.75)]"
                    />
                  </span>
                  <span className="aura-metallic-text">RA</span>
                </div>
                <span className="mt-2.5 text-[10px] tracking-[0.34em] uppercase text-aura-mist/75 group-hover:text-aura-platinum transition-colors">
                  Metal Portraits · CRM
                </span>
              </div>
            </button>

            {/* Primary navigation */}
            <nav
              aria-label="Основная навигация"
              className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-aura-surface/80 border border-aura-border"
            >
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "orders"
                    ? "bg-aura-forest text-white shadow-aura-glow border border-aura-border-strong"
                    : "text-aura-mist hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>Заказы</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ai")}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "ai"
                    ? "bg-aura-forest text-white shadow-aura-glow border border-aura-border-strong"
                    : "text-aura-mist hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>ИИ-разбор</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("analytics")}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === "analytics"
                    ? "bg-aura-forest text-white shadow-aura-glow border border-aura-border-strong"
                    : "text-aura-mist hover:text-white hover:bg-white/5 border border-transparent"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Аналитика</span>
              </button>
            </nav>

            {/* Right controls: health status + new order */}
            <div className="flex items-center gap-3">
              <div
                title={healthError ?? "Статус подключения к API и базе данных"}
                className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs border ${
                  healthError
                    ? "bg-rose-500/10 border-rose-400/30 text-rose-200"
                    : health?.status === "ok" && health.db === "connected"
                      ? "bg-emerald-500/10 border-emerald-400/25 text-emerald-200"
                      : "bg-white/5 border-aura-border text-aura-mist"
                }`}
              >
                {healthError ? (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                    <span>API недоступен</span>
                  </>
                ) : health?.status === "ok" && health.db === "connected" ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>БД подключена</span>
                  </>
                ) : health ? (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>БД отключена</span>
                  </>
                ) : (
                  <span>Проверка API…</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="aura-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Новый заказ</span>
                <span className="sm:hidden">Заказ</span>
              </button>
            </div>
          </div>

          {/* Mobile navigation */}
          <div className="md:hidden pb-3 flex items-center gap-1.5">
            {(
              [
                { id: "orders", label: "Заказы", icon: ClipboardList },
                { id: "ai", label: "ИИ-разбор", icon: Sparkles },
                { id: "analytics", label: "Аналитика", icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  activeTab === id
                    ? "bg-aura-forest text-white border border-aura-border-strong"
                    : "bg-aura-surface/70 text-aura-mist border border-aura-border"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === "orders" && (
          <OrdersList
            refreshKey={refreshKey}
            onSelectOrder={(id) => setSelectedOrderId(id)}
            onCreateOrder={() => setIsCreateOpen(true)}
          />
        )}

        {activeTab === "ai" && (
          <AiParserPanel
            onOpenOrder={(id) => setSelectedOrderId(id)}
            onDraftCreated={(order) => handleOrderCreated(order, false)}
          />
        )}

        {activeTab === "analytics" && (
          <AnalyticsView
            refreshKey={refreshKey}
            onOpenOrder={(id) => setSelectedOrderId(id)}
          />
        )}
      </main>

      {/* Modals */}
      {selectedOrderId !== null && (
        <OrderModal
          orderId={selectedOrderId}
          onClose={() => setSelectedOrderId(null)}
          onOrderUpdated={handleOrderUpdated}
        />
      )}

      {isCreateOpen && (
        <CreateOrderModal
          onClose={() => setIsCreateOpen(false)}
          onCreated={(order) => handleOrderCreated(order, true)}
        />
      )}

      {/* Subtle toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-md aura-panel border-emerald-400/35 px-4 py-3 shadow-2xl flex items-center gap-3"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="text-sm text-aura-ivory">{toast.text}</span>
          {toast.orderId !== undefined && selectedOrderId !== toast.orderId && (
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(toast.orderId ?? null);
                setToast(null);
              }}
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200 underline underline-offset-2 shrink-0"
            >
              Открыть
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Закрыть уведомление"
            className="text-aura-mist hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
