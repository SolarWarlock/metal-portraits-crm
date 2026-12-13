import { FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  FileEdit,
  Loader2,
  Package,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createOrder } from "../api";
import type {
  OrderChannel,
  OrderCreatePayload,
  OrderDetail,
  OrderItemCreate,
} from "../types";
import { ORDER_CHANNELS, getErrorMessage } from "../utils";

interface CreateOrderModalProps {
  onClose: () => void;
  onCreated: (order: OrderDetail) => void;
}

interface DraftItemRow {
  uid: number;
  size: string;
  people_count: string;
  has_pets: boolean;
  has_frame: boolean;
  is_gift: boolean;
  description: string;
  price: string;
}

const SIZE_SUGGESTIONS = ["20x30", "30x40", "40x60", "50x70"];

function parseOptionalNumber(raw: string, fieldLabel: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Поле «${fieldLabel}» должно быть неотрицательным числом`);
  }
  return num;
}

function parseOptionalInteger(raw: string, fieldLabel: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 0) {
    throw new Error(`Поле «${fieldLabel}» должно быть целым неотрицательным числом`);
  }
  return num;
}

export default function CreateOrderModal({
  onClose,
  onCreated,
}: CreateOrderModalProps) {
  const [channel, setChannel] = useState<OrderChannel>("Telegram");
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [contactHandle, setContactHandle] = useState("");

  const [deadlineText, setDeadlineText] = useState("");
  const [budget, setBudget] = useState("");
  const [summary, setSummary] = useState("");
  const [rawMessage, setRawMessage] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");

  const nextItemUidRef = useRef(1);
  const [items, setItems] = useState<DraftItemRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const addItem = () => {
    const uid = nextItemUidRef.current++;
    setItems((prev) => [
      ...prev,
      {
        uid,
        size: "",
        people_count: "",
        has_pets: false,
        has_frame: false,
        is_gift: false,
        description: "",
        price: "",
      },
    ]);
  };

  const removeItem = (uid: number) => {
    setItems((prev) => prev.filter((row) => row.uid !== uid));
  };

  const updateItem = <K extends keyof DraftItemRow>(
    uid: number,
    key: K,
    value: DraftItemRow[K]
  ) => {
    setItems((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, [key]: value } : row))
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    let payload: OrderCreatePayload;
    try {
      const parsedBudget = parseOptionalNumber(budget, "Бюджет");
      const parsedItems: OrderItemCreate[] = items.map((row, idx) => ({
        size: row.size.trim() || null,
        people_count: parseOptionalInteger(
          row.people_count,
          `Кол-во людей (изделие #${idx + 1})`
        ),
        has_pets: row.has_pets,
        has_frame: row.has_frame,
        is_gift: row.is_gift,
        description: row.description.trim() || null,
        price: parseOptionalNumber(row.price, `Цена (изделие #${idx + 1})`),
      }));

      payload = {
        channel,
        client: {
          name: clientName.trim() || null,
          phone: clientPhone.trim() || null,
          contact_handle: contactHandle.trim() || null,
        },
        deadline_text: deadlineText.trim() || null,
        budget: parsedBudget,
        summary: summary.trim() || null,
        raw_message: rawMessage.trim() || null,
        photo_url: photoUrl.trim() || null,
        items: parsedItems,
      };
    } catch (validationErr: unknown) {
      setError(getErrorMessage(validationErr));
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOrder(payload);
      onCreated(created);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-order-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] aura-panel border-aura-border-strong bg-aura-surface flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-aura-border bg-aura-obsidian/70 flex items-center justify-between gap-4">
          <div>
            <h2
              id="create-order-title"
              className="text-lg sm:text-xl font-medium text-white"
            >
              Новый заказ
            </h2>
            <p className="text-xs text-aura-mist mt-0.5">
              Стартовый статус «Новая заявка» назначается автоматически. Можно создать
              черновик без изделий.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно создания заказа"
            className="p-2 rounded-xl text-aura-mist hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {/* Channel & Client */}
          <div className="aura-subpanel p-4 space-y-4">
            <h3 className="text-xs uppercase tracking-[0.18em] text-aura-mist">
              Канал и клиент
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="create-channel"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Канал обращения <span className="text-emerald-300">*</span>
                </label>
                <select
                  id="create-channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as OrderChannel)}
                  className="aura-select w-full"
                >
                  {ORDER_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="create-client-name"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Имя клиента
                </label>
                <input
                  id="create-client-name"
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Например: Марина"
                  className="aura-input"
                />
              </div>

              <div>
                <label
                  htmlFor="create-client-phone"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Телефон
                </label>
                <input
                  id="create-client-phone"
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+7 900 000-00-01"
                  className="aura-input"
                />
              </div>

              <div>
                <label
                  htmlFor="create-client-handle"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Ник в мессенджере / VK
                </label>
                <input
                  id="create-client-handle"
                  type="text"
                  value={contactHandle}
                  onChange={(e) => setContactHandle(e.target.value)}
                  placeholder="@username"
                  className="aura-input"
                />
              </div>
            </div>
          </div>

          {/* Order Details */}
          <div className="aura-subpanel p-4 space-y-4">
            <h3 className="text-xs uppercase tracking-[0.18em] text-aura-mist">
              Параметры заявки
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="create-deadline"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Желаемый срок
                </label>
                <input
                  id="create-deadline"
                  type="text"
                  value={deadlineText}
                  onChange={(e) => setDeadlineText(e.target.value)}
                  placeholder="Например: к 15 марта"
                  className="aura-input"
                />
              </div>

              <div>
                <label
                  htmlFor="create-budget"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Бюджет клиента (₽)
                </label>
                <input
                  id="create-budget"
                  type="number"
                  min="0"
                  step="any"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="Например: 25000"
                  className="aura-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="create-summary"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Краткое описание заказа
                </label>
                <input
                  id="create-summary"
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Портрет мамы на металле в подарок к юбилею"
                  className="aura-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="create-photo-url"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Ссылка на фото (опционально)
                </label>
                <input
                  id="create-photo-url"
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="aura-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="create-raw-message"
                  className="block text-xs text-aura-mist mb-1"
                >
                  Исходное сообщение клиента
                </label>
                <textarea
                  id="create-raw-message"
                  rows={3}
                  value={rawMessage}
                  onChange={(e) => setRawMessage(e.target.value)}
                  placeholder="Вставьте исходный текст переписки…"
                  className="aura-input resize-y"
                />
              </div>
            </div>
          </div>

          {/* Dynamic Items Builder */}
          <div className="aura-subpanel p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-aura-mist">
                <Package className="w-4 h-4" />
                <span>Изделия ({items.length})</span>
              </div>
              <button
                type="button"
                onClick={addItem}
                className="aura-btn-secondary px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить изделие</span>
              </button>
            </div>

            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-aura-border-strong bg-aura-obsidian/45 p-4 flex items-start gap-3">
                <FileEdit className="w-5 h-5 text-amber-200 shrink-0 mt-0.5" />
                <div className="text-xs text-aura-mist leading-relaxed">
                  <p className="text-aura-ivory font-medium">
                    Будет создан черновик без изделий (0 позиций)
                  </p>
                  <p className="mt-0.5">
                    Это удобно, если клиент ещё не назвал формат и количество портретов.
                    Либо нажмите «Добавить изделие», чтобы указать позиции сразу.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div
                    key={item.uid}
                    className="rounded-xl border border-aura-border bg-aura-obsidian/70 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
                        Изделие #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.uid)}
                        aria-label={`Удалить изделие #${idx + 1}`}
                        className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Удалить</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-aura-mist mb-1">
                          Размер
                        </label>
                        <input
                          type="text"
                          list={`size-options-${item.uid}`}
                          value={item.size}
                          onChange={(e) => updateItem(item.uid, "size", e.target.value)}
                          placeholder="30x40"
                          className="aura-input py-2"
                        />
                        <datalist id={`size-options-${item.uid}`}>
                          {SIZE_SUGGESTIONS.map((sz) => (
                            <option key={sz} value={sz} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="block text-[11px] text-aura-mist mb-1">
                          Кол-во людей
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.people_count}
                          onChange={(e) =>
                            updateItem(item.uid, "people_count", e.target.value)
                          }
                          placeholder="1"
                          className="aura-input py-2"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-aura-mist mb-1">
                          Цена (₽)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.price}
                          onChange={(e) => updateItem(item.uid, "price", e.target.value)}
                          placeholder="8500"
                          className="aura-input py-2"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-8">
                        <label className="block text-[11px] text-aura-mist mb-1">
                          Описание изделия
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateItem(item.uid, "description", e.target.value)
                          }
                          placeholder="Портрет мамы, цветная гравировка…"
                          className="aura-input py-2"
                        />
                      </div>

                      <div className="sm:col-span-4 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <label className="inline-flex items-center gap-2 text-xs text-aura-platinum cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.has_pets}
                            onChange={(e) =>
                              updateItem(item.uid, "has_pets", e.target.checked)
                            }
                            className="w-4 h-4 rounded border-aura-border bg-aura-obsidian text-emerald-500 focus:ring-emerald-400/30"
                          />
                          <span>На фото есть питомцы</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs text-aura-platinum cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.has_frame}
                            onChange={(e) =>
                              updateItem(item.uid, "has_frame", e.target.checked)
                            }
                            className="w-4 h-4 rounded border-aura-border bg-aura-obsidian text-sky-400 focus:ring-sky-400/30"
                          />
                          <span>С рамой</span>
                        </label>

                        <label className="inline-flex items-center gap-2 text-xs text-aura-platinum cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.is_gift}
                            onChange={(e) =>
                              updateItem(item.uid, "is_gift", e.target.checked)
                            }
                            className="w-4 h-4 rounded border-aura-border bg-aura-obsidian text-fuchsia-400 focus:ring-fuchsia-400/30"
                          />
                          <span>Подарок</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="pt-2 border-t border-aura-border flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="aura-btn-secondary px-4 py-2.5 rounded-xl text-sm font-medium"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="aura-btn-primary px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {items.length === 0 ? "Создать черновик заказа" : "Создать заказ"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
