import { FormEvent, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  FilePlus2,
  Frame,
  Gift,
  HelpCircle,
  Loader2,
  MessageCircleQuestion,
  Package,
  PawPrint,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { createOrder, parseAiMessage } from "../api";
import { AI_MESSAGE_PRESETS, type MessagePreset } from "../presets";
import type {
  AiParseResponse,
  OrderChannel,
  OrderCreatePayload,
  OrderDetail,
} from "../types";
import {
  CHANNEL_BADGE_STYLES,
  INTENT_META,
  ORDER_CHANNELS,
  STATUS_BADGE_STYLES,
  formatCurrency,
  formatDateTime,
  getErrorMessage,
} from "../utils";

interface AiParserPanelProps {
  onOpenOrder: (orderId: number) => void;
  onDraftCreated: (order: OrderDetail) => void;
}

export default function AiParserPanel({
  onOpenOrder,
  onDraftCreated,
}: AiParserPanelProps) {
  const [channel, setChannel] = useState<OrderChannel>("Telegram");
  const [message, setMessage] = useState("");
  const [activePresetId, setActivePresetId] = useState<number | null>(null);

  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<AiParseResponse | null>(null);
  const [parsedSource, setParsedSource] = useState<{
    message: string;
    channel: OrderChannel;
  } | null>(null);

  const [confirmExistingDraft, setConfirmExistingDraft] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderDetail | null>(null);
  const [copiedQuestions, setCopiedQuestions] = useState(false);

  const applyPreset = (preset: MessagePreset) => {
    setActivePresetId(preset.id);
    setChannel(preset.channel);
    setMessage(preset.message);
    setResult(null);
    setParsedSource(null);
    setConfirmExistingDraft(false);
    setParseError(null);
    setCreateError(null);
    setCreatedOrder(null);
  };

  const handleParse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) {
      setParseError("Введите сообщение клиента или выберите один из 6 пресетов.");
      return;
    }

    setParsing(true);
    setParseError(null);
    setCreateError(null);
    setCreatedOrder(null);
    setConfirmExistingDraft(false);

    try {
      const data = await parseAiMessage({ message: trimmed, channel });
      setResult(data);
      setParsedSource({ message: trimmed, channel });
    } catch (err: unknown) {
      setResult(null);
      setParsedSource(null);
      setParseError(getErrorMessage(err));
    } finally {
      setParsing(false);
    }
  };

  const handleCopyQuestions = async () => {
    if (!result || result.questions_for_client.length === 0) return;
    const text = result.questions_for_client
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuestions(true);
      window.setTimeout(() => setCopiedQuestions(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
  };

  const handleCreateDraft = async () => {
    if (!result || !parsedSource) return;

    setCreatingDraft(true);
    setCreateError(null);
    try {
      const payload: OrderCreatePayload = {
        channel: parsedSource.channel,
        client: {
          name: result.client.name,
          phone: result.client.phone,
          contact_handle: result.client.contact_handle,
        },
        deadline_text: result.deadline_text,
        budget: result.budget,
        summary: result.summary,
        raw_message: parsedSource.message,
        items: result.items.map((item) => ({
          size: item.size,
          people_count: item.people_count,
          has_pets: item.has_pets,
          has_frame: item.has_frame,
          is_gift: item.is_gift,
          description: item.description,
          price: item.price,
        })),
      };
      const order = await createOrder(payload);
      setCreatedOrder(order);
      onDraftCreated(order);
    } catch (err: unknown) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreatingDraft(false);
    }
  };

  const isExistingInquiry = result?.intent === "existing_order_inquiry";
  const canCreateDraft = Boolean(
    result &&
      parsedSource &&
      !creatingDraft &&
      (!isExistingInquiry || confirmExistingDraft)
  );

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.26em] text-aura-mist">
            Интеллектуальный разбор переписок
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-light tracking-wide text-white">
            ИИ-помощник оператора AURA
          </h1>
        </div>

        <div className="aura-subpanel px-4 py-2.5 flex items-center gap-2.5 text-xs text-emerald-200 border-emerald-400/25">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-300" />
          <span>
            Безопасный предпросмотр: <strong>POST /api/ai/parse</strong> не пишет в БД.
            Заказ создаётся только по явному нажатию кнопки.
          </span>
        </div>
      </div>

      {/* 6 Control Presets */}
      <div className="aura-panel p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs uppercase tracking-[0.18em] text-aura-mist">
            6 контрольных сообщений из спецификации
          </span>
          <span className="text-xs text-aura-mist/80">
            Клик подставит текст и канал сообщения
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {AI_MESSAGE_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`text-left rounded-xl p-3 border transition-all ${
                  isSelected
                    ? "bg-aura-forest/80 border-emerald-400/45 shadow-aura-glow"
                    : "bg-aura-obsidian/65 border-aura-border hover:border-aura-border-strong hover:bg-aura-elevated/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {preset.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${CHANNEL_BADGE_STYLES[preset.channel]}`}
                  >
                    {preset.channel}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-aura-mist truncate">{preset.hint}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Two-column workspace: Input (left) + Structured Output (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form */}
        <form
          onSubmit={(e) => void handleParse(e)}
          className="lg:col-span-5 aura-panel p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">Сообщение клиента</h2>
            <div className="flex items-center gap-2">
              <label htmlFor="ai-channel-select" className="text-xs text-aura-mist">
                Канал:
              </label>
              <select
                id="ai-channel-select"
                value={channel}
                onChange={(e) => setChannel(e.target.value as OrderChannel)}
                className="aura-select py-1.5 px-3 text-xs"
              >
                {ORDER_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <textarea
              rows={7}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setActivePresetId(null);
              }}
              placeholder="Вставьте сообщение клиента из Telegram, WhatsApp, VK или сайта…"
              aria-label="Текст сообщения клиента для разбора"
              className="aura-input resize-y leading-relaxed"
            />
          </div>

          {parseError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
              <span>{parseError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-aura-mist">
              Разбор не сохраняет данные в БД · статус и скидка защищены схемой
            </span>
            <button
              type="submit"
              disabled={parsing || !message.trim()}
              className="aura-btn-primary px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0"
            >
              {parsing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Разбираем…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Разобрать</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Structured Result Panel */}
        <div className="lg:col-span-7 space-y-4">
          {parsing ? (
            <div className="aura-panel p-10 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-300" />
              <p className="text-sm font-medium text-white">
                Анализируем сообщение клиента…
              </p>
              <p className="text-xs text-aura-mist max-w-sm">
                Извлекаем намерение, контакты, параметры изделий и проверяем текст на
                попытки манипуляции.
              </p>
            </div>
          ) : !result ? (
            <div className="aura-panel p-10 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-aura-elevated border border-aura-border flex items-center justify-center text-emerald-300 mb-3">
                <Sparkles className="w-6 h-6" />
              </div>
              <p className="text-base font-medium text-white">
                Результат разбора появится здесь
              </p>
              <p className="mt-1.5 text-xs text-aura-mist max-w-md leading-relaxed">
                Выберите один из 6 контрольных пресетов выше или вставьте произвольное
                сообщение и нажмите «Разобрать». Неуказанные поля будут честно отмечены
                как <span className="aura-null-pill">Не указано</span>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Intent header card */}
              <div className="aura-panel p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] uppercase tracking-[0.18em] text-aura-mist">
                      Определённое намерение (intent)
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${INTENT_META[result.intent].badgeClass}`}
                      >
                        {INTENT_META[result.intent].label}
                      </span>
                      <span className="text-xs font-mono text-aura-mist">
                        {result.intent}
                      </span>
                    </div>
                  </div>
                  {parsedSource && (
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${CHANNEL_BADGE_STYLES[parsedSource.channel]}`}
                    >
                      Канал: {parsedSource.channel}
                    </span>
                  )}
                </div>

                <p className="text-xs text-aura-mist">
                  {INTENT_META[result.intent].description}
                </p>

                {/* Warnings banner (e.g., prompt injection) */}
                {result.warnings.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-xl border-2 border-amber-400/60 bg-gradient-to-r from-rose-950/75 via-amber-950/65 to-rose-950/75 p-4 space-y-2 shadow-lg"
                  >
                    <div className="flex items-center gap-2 text-amber-200 font-semibold text-sm">
                      <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0" />
                      <span>
                        Предупреждения безопасности ({result.warnings.length})
                      </span>
                    </div>
                    <ul className="list-disc list-inside space-y-1 text-xs text-amber-100 leading-relaxed">
                      {result.warnings.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Existing order snapshot card */}
                {(result.existing_order_id !== null ||
                  result.existing_order_snapshot !== null) && (
                  <div className="rounded-xl border border-sky-400/40 bg-sky-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white font-mono">
                          Найден заказ #
                          {result.existing_order_snapshot?.id ??
                            result.existing_order_id}
                        </span>
                        {result.existing_order_snapshot && (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE_STYLES[result.existing_order_snapshot.status]}`}
                          >
                            {result.existing_order_snapshot.status}
                          </span>
                        )}
                      </div>
                      {result.existing_order_snapshot ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100">
                            <span>
                              <span className="text-sky-200/75">Изделий:</span>{" "}
                              <strong className="font-medium text-white">
                                {result.existing_order_snapshot.items_count === 0
                                  ? "0 (черновик)"
                                  : result.existing_order_snapshot.items_count}
                              </strong>
                            </span>
                            <span>
                              <span className="text-sky-200/75">Бюджет:</span>{" "}
                              <strong className="font-medium text-white tabular-nums">
                                {result.existing_order_snapshot.budget !== null
                                  ? formatCurrency(result.existing_order_snapshot.budget)
                                  : "Не указан"}
                              </strong>
                            </span>
                            <span>
                              <span className="text-sky-200/75">Срок:</span>{" "}
                              <strong className="font-medium text-white">
                                {result.existing_order_snapshot.deadline_text ??
                                  "Не указан"}
                              </strong>
                            </span>
                          </div>
                          <p className="text-xs text-sky-200/80">
                            Последнее обновление:{" "}
                            {formatDateTime(result.existing_order_snapshot.updated_at)}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-sky-200/80">
                          Упомянут номер заказа #{result.existing_order_id} (карточка не
                          вернула снимок из БД).
                        </p>
                      )}
                    </div>

                    {(result.existing_order_snapshot?.id ?? result.existing_order_id) !==
                      null && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenOrder(
                            (result.existing_order_snapshot?.id ??
                              result.existing_order_id) as number
                          )
                        }
                        className="aura-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>
                          Открыть заказ #
                          {result.existing_order_snapshot?.id ??
                            result.existing_order_id}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Extracted Client & Order fields */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-xs uppercase tracking-[0.18em] text-emerald-200 font-medium">
                    Извлечено из сообщения
                  </span>
                  <span className="text-[11px] text-aura-mist">
                    Данные из текста клиента (не карточка из БД)
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="aura-panel p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                      <User className="w-3.5 h-3.5" />
                      <span>Данные клиента</span>
                    </div>
                    <dl className="space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-aura-mist">Имя</dt>
                        <dd className="text-right font-medium text-white">
                          {result.client.name ?? (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-aura-mist">Телефон</dt>
                        <dd className="text-right text-aura-ivory">
                          {result.client.phone ?? (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-aura-mist">Ник / контакт</dt>
                        <dd className="text-right text-aura-ivory">
                          {result.client.contact_handle ?? (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="aura-panel p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Параметры заказа</span>
                    </div>
                    <dl className="space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-aura-mist">Срок</dt>
                        <dd className="text-right text-white">
                          {result.deadline_text ?? (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-aura-mist">Бюджет</dt>
                        <dd className="text-right text-white tabular-nums">
                          {result.budget !== null ? (
                            formatCurrency(result.budget)
                          ) : (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                      <div className="pt-1 border-t border-aura-border/60">
                        <dt className="text-xs text-aura-mist mb-1">Резюме</dt>
                        <dd className="text-xs text-aura-ivory leading-relaxed">
                          {result.summary ?? (
                            <span className="aura-null-pill">Не указано</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>

              {/* Extracted Items */}
              <div className="aura-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                    <Package className="w-4 h-4" />
                    <span>Извлечённые изделия ({result.items.length})</span>
                  </div>
                </div>

                {result.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-aura-border bg-aura-obsidian/50 p-3.5 text-xs text-aura-mist">
                    Изделия не указаны в тексте (при сохранении будет создан черновик с 0
                    изделиями).
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {result.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-aura-border bg-aura-obsidian/65 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-aura-mist">
                              #{idx + 1}
                            </span>
                            <span className="text-xs text-aura-mist">Размер:</span>
                            {item.size ? (
                              <span className="text-xs font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded-md">
                                {item.size}
                              </span>
                            ) : (
                              <span className="aura-null-pill">Не указано</span>
                            )}
                            <span className="inline-flex items-center gap-1 text-xs text-aura-mist ml-1">
                              <Users className="w-3.5 h-3.5" />
                              Людей:
                            </span>
                            {item.people_count !== null ? (
                              <span className="text-xs font-medium text-white">
                                {item.people_count}
                              </span>
                            ) : (
                              <span className="aura-null-pill">Не указано</span>
                            )}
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

                          <div className="text-xs">
                            <span className="text-aura-mist mr-1.5">Цена:</span>
                            {item.price !== null ? (
                              <span className="font-semibold text-white tabular-nums">
                                {formatCurrency(item.price)}
                              </span>
                            ) : (
                              <span className="aura-null-pill">Не указано</span>
                            )}
                          </div>
                        </div>

                        <div className="text-xs text-aura-platinum">
                          {item.description ?? (
                            <span className="aura-null-pill">Описание не указано</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Missing Info + Questions for Client */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="aura-panel p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-amber-200">
                    <HelpCircle className="w-4 h-4" />
                    <span>Чего не хватает ({result.missing_info.length})</span>
                  </div>
                  {result.missing_info.length === 0 ? (
                    <p className="text-xs text-aura-mist">
                      Критичных пробелов не отмечено.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-aura-ivory">
                      {result.missing_info.map((info, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-300 mt-1.5 shrink-0" />
                          <span className="leading-relaxed">{info}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="aura-panel p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-emerald-200">
                      <MessageCircleQuestion className="w-4 h-4" />
                      <span>Вопросы клиенту ({result.questions_for_client.length})</span>
                    </div>
                    {result.questions_for_client.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyQuestions()}
                        className="aura-btn-secondary px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5"
                      >
                        {copiedQuestions ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-300" />
                            <span>Скопировано</span>
                          </>
                        ) : (
                          <>
                            <ClipboardCopy className="w-3.5 h-3.5" />
                            <span>Копировать</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {result.questions_for_client.length === 0 ? (
                    <p className="text-xs text-aura-mist">
                      Уточняющих вопросов нет.
                    </p>
                  ) : (
                    <ol className="space-y-1.5 text-xs text-aura-ivory list-decimal list-inside">
                      {result.questions_for_client.map((q, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {q}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>

              {/* Explicit Draft Creation Section */}
              <div className="aura-panel p-5 border-emerald-400/25 space-y-4">
                {isExistingInquiry && (
                  <div className="rounded-xl border border-amber-400/45 bg-amber-950/40 p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-amber-200">
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-300" />
                      <div className="text-xs leading-relaxed">
                        <p className="font-semibold text-sm text-amber-100">
                          Это обращение по существующему заказу, а не новая заявка
                        </p>
                        <p className="mt-1">
                          Обычно в этом случае достаточно открыть карточку существующего
                          заказа и ответить клиенту. Создание нового черновика может
                          привести к дублированию.
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-amber-100 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={confirmExistingDraft}
                        onChange={(e) => setConfirmExistingDraft(e.target.checked)}
                        className="w-4 h-4 rounded border-amber-400/50 bg-aura-obsidian text-emerald-500"
                      />
                      <span>
                        Подтверждаю, что действительно хочу создать новый черновик заказа
                      </span>
                    </label>
                  </div>
                )}

                {createError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                    <span>{createError}</span>
                  </div>
                )}

                {createdOrder ? (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-emerald-200 text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                      <span>
                        Черновик <strong>#{createdOrder.id}</strong> создан в статусе «
                        {createdOrder.status}».
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenOrder(createdOrder.id)}
                      className="aura-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Открыть заказ #{createdOrder.id}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-aura-mist leading-relaxed">
                      <p className="text-aura-platinum font-medium">
                        Сохранить результат как черновик в CRM
                      </p>
                      <p>
                        Бэкенд создаст заказ в статусе «Новая заявка» с записью в историю
                        статусов.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!canCreateDraft}
                      onClick={() => void handleCreateDraft()}
                      className="aura-btn-primary px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      {creatingDraft ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FilePlus2 className="w-4 h-4" />
                      )}
                      <span>Создать черновик заказа</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
