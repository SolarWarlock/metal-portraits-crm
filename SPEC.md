# SPEC.md — Спецификация Mini-CRM металлических портретов

Единый технический контракт для всех этапов разработки и субагентов.

---

## 1. Цель и границы проекта
Собрать рабочую мини-CRM для мастерской металлических портретов: путь заказа от первого сообщения клиента до получения, чистая SQL-аналитика, ИИ-разбор переписок в черновик заказа и BI-дашборд в Metabase.

### Чего НЕ делать (Out of Scope для MVP)
- Не добавлять авторизацию/JWT и роли пользователей.
- Не поднимать S3/MinIO (достаточно опционального поля `photo_url` в `orders`).
- Не поднимать ClickHouse или брокеры очередей.
- Не использовать ORM (SQLAlchemy ORM и др.) — только чистый SQL через `psycopg` (v3).
- Не запускать Metabase в дефолтном `docker compose up` — только через `profiles: ["bi"]`.

---

## 2. Структура репозитория

```text
metal-portraits-crm/
├── AGENTS.md
├── SPEC.md
├── README.md
├── docker-compose.yml
├── .env.example
├── .gitignore
├── db/
│   ├── schema.sql              # Таблицы, ключи, CHECK, индексы
│   ├── views.sql               # SQL Views для Metabase (поверх аналитики)
│   ├── analytics.sql           # 4 отчёта на чистом SQL с маркерами -- name: ...
│   └── seed.py                 # Идемпотентная генерация ~200 заказов за 6 месяцев
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py                 # FastAPI app, CORS, подключение роутеров, lifespan
│   ├── config.py               # Pydantic Settings из .env
│   ├── db.py                   # psycopg_pool + helper для транзакций
│   ├── schemas.py              # Все Pydantic v2 модели запросов и ответов
│   ├── routers/
│   │   ├── orders.py           # CRUD заказов и смена статусов
│   │   ├── analytics.py        # Эндпоинты аналитики (читает db/analytics.sql)
│   │   └── ai.py               # POST /api/ai/parse
│   ├── services/
│   │   ├── orders.py           # SQL-операции с заказами и историей статусов
│   │   └── analytics.py        # Парсер и исполнитель db/analytics.sql
│   └── ai/
│       ├── prompts.py          # Системный промпт + защита от prompt injection
│       └── parser.py           # Клиент Gemini (google-genai) + OpenAI-compatible fallback
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf              # Раздача SPA + proxy /api/ -> http://backend:8000/api/
│   ├── package.json
│   └── src/
│       ├── api.ts              # Типизированный REST-клиент (/api/...)
│       ├── types.ts            # TS-интерфейсы строго по контрактам ниже
│       ├── presets.ts          # 6 контрольных сообщений из ТЗ
│       ├── App.tsx
│       └── components/         # OrdersList, OrderModal, CreateOrderModal, AiParserPanel, AnalyticsView
└── tests/
    ├── conftest.py
    ├── test_api.py
    ├── test_analytics.py
    └── test_ai_parser.py