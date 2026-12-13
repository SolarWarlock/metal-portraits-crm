"""Идемпотентный генератор тестовых данных (~200 заказов за последние 6 месяцев).

Запуск:
    python db/seed.py

Если таблица `orders` уже содержит записи, скрипт завершается без изменений.
"""

from __future__ import annotations

import os
import random
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

import psycopg

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.config import normalize_database_url

PIPELINE_STATUSES = [
    "Новая заявка",
    "Ждём фото",
    "Макет на согласовании",
    "Оплачен",
    "В производстве",
    "Отправлен",
    "Получен",
]

CHANNELS = ["Telegram", "WhatsApp", "сайт", "VK"]
CHANNEL_WEIGHTS = [38, 28, 20, 14]

# Реалистичная прайс-матрица по размерам металлических портретов
SIZE_BASE_PRICES: dict[str, int] = {
    "20x30": 4900,
    "30x40": 7900,
    "40x60": 11900,
    "50x70": 16500,
    "60x90": 22500,
}

FIRST_NAMES = [
    "Анна", "Марина", "Екатерина", "Ольга", "Татьяна", "Наталья", "Светлана", "Ирина",
    "Юлия", "Дарья", "Ксения", "Полина", "Алина", "Виктория", "Валерия",
    "Алексей", "Дмитрий", "Сергей", "Андрей", "Максим", "Иван", "Евгений",
    "Михаил", "Николай", "Артём", "Роман", "Павел", "Кирилл", "Владимир", "Денис",
]

LAST_NAMES = [
    "Смирнова", "Иванова", "Кузнецова", "Соколова", "Попова", "Лебедева", "Козлова",
    "Новикова", "Морозова", "Петрова", "Волкова", "Соловьёва", "Васильева", "Зайцева",
    "Смирнов", "Иванов", "Кузнецов", "Соколов", "Попов", "Лебедев", "Козлов",
    "Новиков", "Морозов", "Петров", "Волков", "Соловьёв", "Васильев", "Зайцев",
]

PORTRAIT_SUBJECTS = [
    "Портрет мамы на металле к юбилею",
    "Семейный портрет на стену в гостиную",
    "Парный портрет на годовщину свадьбы",
    "Портрет отца на металле",
    "Подарочный портрет родителей",
    "Портрет с питомцем в стиле минимализм",
    "Интерьерный портрет в подарок руководителю",
    "Портрет бабушки и дедушки по старому фото",
    "Свадебный портрет на матовом металле",
    "Портрет друга на день рождения",
]

DEADLINES = [
    None,
    None,
    "к юбилею через 2 недели",
    "до конца месяца",
    "к 15 числу",
    "срочно, за неделю",
    "к дню рождения",
    "к годовщине",
]

STAGE_COMMENTS = {
    "Новая заявка": "Заказ создан",
    "Ждём фото": "Запросили исходное фото у клиента",
    "Макет на согласовании": "Дизайнер отправил макет клиенту",
    "Оплачен": "Поступила оплата по счёту",
    "В производстве": "Передано в цех лазерной гравировки",
    "Отправлен": "Передано в службу доставки СДЭК",
    "Получен": "Клиент подтвердил получение",
    "Отменён": "Клиент отменил заказ",
}

TOTAL_ORDERS = 200
SPECIAL_ORDER_INDEX = 42  # 1001 + 42 = 1043


def build_stage_timestamps(
    rng: random.Random,
    stages: list[str],
    now: datetime,
    *,
    is_stuck: bool = False,
    created_days_ago_range: tuple[int, int] = (20, 175),
) -> list[tuple[str | None, str, datetime]]:
    """Строит строго монотонную хронологию статусов, не выходящую за `now`."""
    # Типичные интервалы (в часах) до следующего этапа
    step_hours_ranges: dict[str, tuple[int, int]] = {
        "Ждём фото": (1, 18),
        "Макет на согласовании": (12, 60),
        "Оплачен": (4, 48),
        "В производстве": (4, 36),
        "Отправлен": (48, 168),   # 2–7 дней от оплаты/производства до отправки
        "Получен": (72, 192),     # 3–8 дней в пути
        "Отменён": (6, 96),
    }

    deltas: list[timedelta] = []
    for stage in stages[1:]:
        lo, hi = step_hours_ranges.get(stage, (4, 48))
        hours = rng.uniform(lo, hi)
        deltas.append(timedelta(hours=hours))

    total_span = sum(deltas, timedelta())

    if is_stuck:
        # Последний переход — строго от 6 до 22 дней назад (зависший заказ > 5 дней)
        stuck_days = rng.uniform(6.2, 22.0)
        last_ts = now - timedelta(days=stuck_days)
        start_ts = last_ts - total_span
    elif stages[-1] not in ("Получен", "Отменён"):
        # Активный независший заказ — последний переход в пределах последних 0.2–4.2 дней
        recent_days = rng.uniform(0.2, 4.2)
        last_ts = now - timedelta(days=recent_days)
        start_ts = last_ts - total_span
    else:
        # Завершённый или отменённый заказ — распределяем равномерно по последним 6 месяцам
        min_days, max_days = created_days_ago_range
        min_start_days = max(min_days, total_span.total_seconds() / 86400.0 + 1.0)
        days_ago = rng.uniform(min_start_days, max_days)
        start_ts = now - timedelta(days=days_ago)

    # Страховка от превышения `now`
    if start_ts + total_span > now - timedelta(minutes=10):
        start_ts = now - total_span - timedelta(minutes=15)

    history: list[tuple[str | None, str, datetime]] = []
    current_ts = start_ts
    prev_status: str | None = None
    for idx, stage in enumerate(stages):
        if idx > 0:
            current_ts = current_ts + deltas[idx - 1]
        history.append((prev_status, stage, current_ts))
        prev_status = stage

    return history


def generate_items(
    rng: random.Random,
    *,
    is_draft_empty: bool,
    status: str,
) -> list[dict]:
    """Генерирует 0..3 изделия для заказа."""
    if is_draft_empty:
        return []

    count = rng.choices([1, 2, 3], weights=[72, 22, 6], k=1)[0]
    items: list[dict] = []
    is_early_stage = status in ("Новая заявка", "Ждём фото")

    for i in range(count):
        size = rng.choice(list(SIZE_BASE_PRICES.keys()))
        people = rng.choices([1, 2, 3, 4, 5], weights=[35, 35, 15, 10, 5], k=1)[0]
        has_pets = rng.random() < 0.16

        if is_early_stage and rng.random() < 0.35:
            # Для ранних этапов допускаем неуточнённые поля (NULL)
            price = None
            item_size = size if rng.random() > 0.3 else None
        else:
            base = SIZE_BASE_PRICES[size]
            extra_people = max(0, people - 1) * 900
            pet_extra = 700 if has_pets else 0
            price = Decimal(base + extra_people + pet_extra)
            item_size = size

        desc = rng.choice(PORTRAIT_SUBJECTS)
        if count > 1:
            desc = f"{desc} (изделие {i + 1})"

        items.append(
            {
                "size": item_size,
                "people_count": people,
                "has_pets": has_pets,
                "has_frame": rng.random() < 0.35,
                "is_gift": rng.random() < 0.40,
                "description": desc,
                "price": price,
            }
        )
    return items


def build_order_blueprints(rng: random.Random) -> list[dict]:
    """Формирует план 200 заказов с гарантированным #1043, черновиками и зависшими."""
    blueprints: list[dict] = []

    # 1. Завершённые («Получен») — 68 заказов
    for _ in range(68):
        blueprints.append({"target": "Получен", "stuck": False, "draft_empty": False})

    # 2. Отправленные («Отправлен») — 20 заказов (из них 2 зависли в пути >5 дн.)
    for i in range(20):
        blueprints.append({"target": "Отправлен", "stuck": i < 2, "draft_empty": False})

    # 3. В производстве — 19 заказов (+ #1043 отдельно => всего 20; 5 зависших)
    for i in range(19):
        blueprints.append({"target": "В производстве", "stuck": i < 5, "draft_empty": False})

    # 4. Оплачен — 12 заказов (2 зависших)
    for i in range(12):
        blueprints.append({"target": "Оплачен", "stuck": i < 2, "draft_empty": False})

    # 5. Макет на согласовании — 16 заказов (5 зависших)
    for i in range(16):
        blueprints.append({"target": "Макет на согласовании", "stuck": i < 5, "draft_empty": False})

    # 6. Ждём фото — 16 заказов (4 зависших, 2 без изделий)
    for i in range(16):
        blueprints.append({"target": "Ждём фото", "stuck": i < 4, "draft_empty": i in (14, 15)})

    # 7. Новая заявка — 14 заказов (9 черновиков без изделий, 2 зависших)
    for i in range(14):
        blueprints.append({"target": "Новая заявка", "stuck": i < 2, "draft_empty": i < 9})

    # 8. Отменён — 34 заказа (отмена на разных этапах, в т.ч. 3 после оплаты)
    cancel_from_stages = (
        ["Новая заявка"] * 10
        + ["Ждём фото"] * 11
        + ["Макет на согласовании"] * 10
        + ["Оплачен"] * 3
    )
    for cancel_from in cancel_from_stages:
        blueprints.append(
            {
                "target": "Отменён",
                "cancel_from": cancel_from,
                "stuck": False,
                "draft_empty": cancel_from == "Новая заявка" and rng.random() < 0.4,
            }
        )

    assert len(blueprints) == TOTAL_ORDERS - 1, f"Expected 199 blueprints, got {len(blueprints)}"
    rng.shuffle(blueprints)

    # Вставляем специальный заказ #1043 ровно на индекс 42 (1001 + 42 = 1043)
    blueprints.insert(SPECIAL_ORDER_INDEX, {"special_1043": True})
    return blueprints


def pick_channel(rng: random.Random, target_status: str) -> str:
    """Подбирает канал с небольшим реалистичным смещением конверсии по каналам."""
    if target_status in ("Оплачен", "В производстве", "Отправлен", "Получен"):
        return rng.choices(CHANNELS, weights=[42, 27, 22, 9], k=1)[0]
    return rng.choices(CHANNELS, weights=[33, 29, 18, 20], k=1)[0]


def ensure_schema(conn: psycopg.Connection) -> None:
    schema_path = Path(__file__).resolve().parent / "schema.sql"
    if schema_path.exists():
        sql = schema_path.read_text(encoding="utf-8")
        with conn.cursor() as cur:
            cur.execute(sql)
        conn.commit()


def seed_database(database_url: str) -> int:
    """Заполняет БД тестовыми данными, если `orders` пуста. Возвращает итоговое число заказов."""
    rng = random.Random(42)
    now = datetime.now(timezone.utc).replace(microsecond=0)

    with psycopg.connect(database_url) as conn:
        ensure_schema(conn)

        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM orders")
            existing = cur.fetchone()[0]
            if existing > 0:
                print(f"[seed] Таблица orders уже содержит {existing} записей — пропуск.")
                return existing

        # Генерируем пул из 150 клиентов
        client_ids: list[int] = []
        with conn.transaction():
            with conn.cursor() as cur:
                for idx in range(150):
                    first = rng.choice(FIRST_NAMES)
                    last = rng.choice(LAST_NAMES)
                    name = f"{first} {last}"
                    phone = f"+7 9{rng.randint(10, 99)} {rng.randint(100, 999)}-{rng.randint(10, 99)}-{rng.randint(10, 99)}"
                    handle = f"@{first.lower()}_{idx + 10}" if rng.random() < 0.55 else None
                    created_at = now - timedelta(days=rng.uniform(5, 185))
                    cur.execute(
                        """
                        INSERT INTO clients (name, phone, contact_handle, created_at)
                        VALUES (%s, %s, %s, %s)
                        RETURNING id
                        """,
                        (name, phone, handle, created_at),
                    )
                    client_ids.append(cur.fetchone()[0])

                # Клиент для контрольного заказа #1043 (Елена)
                cur.execute(
                    """
                    INSERT INTO clients (name, phone, contact_handle, created_at)
                    VALUES (%s, %s, %s, %s)
                    RETURNING id
                    """,
                    ("Елена", "+7 900 123-45-67", "@elena_portrait", now - timedelta(days=26)),
                )
                elena_client_id = cur.fetchone()[0]

                blueprints = build_order_blueprints(rng)

                for bp in blueprints:
                    if bp.get("special_1043"):
                        history = [
                            (None, "Новая заявка", now - timedelta(days=25)),
                            ("Новая заявка", "Ждём фото", now - timedelta(days=24, hours=16)),
                            ("Ждём фото", "Макет на согласовании", now - timedelta(days=23, hours=10)),
                            ("Макет на согласовании", "Оплачен", now - timedelta(days=22, hours=6)),
                            ("Оплачен", "В производстве", now - timedelta(days=21)),
                        ]
                        created_at = history[0][2]
                        updated_at = history[-1][2]
                        cur.execute(
                            """
                            INSERT INTO orders (
                                client_id, channel, status, deadline_text, budget,
                                summary, raw_message, photo_url, created_at, updated_at
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                            RETURNING id
                            """,
                            (
                                elena_client_id,
                                "Telegram",
                                "В производстве",
                                None,
                                Decimal("10000.00"),
                                "Металлический портрет 30x40 в подарок",
                                "Здравствуйте! Хочу заказать металлический портрет 30x40 на двоих.",
                                None,
                                created_at,
                                updated_at,
                            ),
                        )
                        order_id = cur.fetchone()[0]
                        assert order_id == 1043, f"Expected special order id 1043, got {order_id}"

                        cur.execute(
                            """
                            INSERT INTO order_items (order_id, size, people_count, has_pets, has_frame, is_gift, description, price)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                            """,
                            (order_id, "30x40", 2, False, True, True, "Парный портрет на металле", Decimal("8500.00")),
                        )

                        for from_st, to_st, changed_at in history:
                            cur.execute(
                                """
                                INSERT INTO order_status_history (order_id, from_status, to_status, comment, changed_at)
                                VALUES (%s, %s, %s, %s, %s)
                                """,
                                (order_id, from_st, to_st, STAGE_COMMENTS.get(to_st), changed_at),
                            )
                        continue

                    target = bp["target"]
                    is_stuck = bp["stuck"]
                    is_draft_empty = bp["draft_empty"]

                    if target == "Отменён":
                        cancel_from = bp["cancel_from"]
                        end_idx = PIPELINE_STATUSES.index(cancel_from) + 1
                        stages = PIPELINE_STATUSES[:end_idx] + ["Отменён"]
                    else:
                        end_idx = PIPELINE_STATUSES.index(target) + 1
                        stages = PIPELINE_STATUSES[:end_idx]

                    history = build_stage_timestamps(
                        rng,
                        stages,
                        now,
                        is_stuck=is_stuck,
                    )
                    created_at = history[0][2]
                    updated_at = history[-1][2]
                    channel = pick_channel(rng, target)

                    # Для части пустых черновиков создаём анонимного клиента с NULL-полями
                    if is_draft_empty and rng.random() < 0.35:
                        cur.execute(
                            """
                            INSERT INTO clients (name, phone, contact_handle, created_at)
                            VALUES (%s, %s, %s, %s)
                            RETURNING id
                            """,
                            (None, None, None, created_at),
                        )
                        client_id = cur.fetchone()[0]
                    else:
                        client_id = rng.choice(client_ids)

                    items = generate_items(rng, is_draft_empty=is_draft_empty, status=target)
                    items_total = sum(
                        (item["price"] for item in items if item["price"] is not None),
                        Decimal("0"),
                    )
                    budget = (
                        items_total + Decimal(rng.choice([0, 1000, 2500, 5000]))
                        if items_total > 0 and rng.random() < 0.5
                        else (Decimal(rng.choice([10000, 15000, 20000, 25000])) if rng.random() < 0.25 else None)
                    )
                    summary = rng.choice(PORTRAIT_SUBJECTS) if not is_draft_empty else "Первичное обращение без деталей"
                    deadline_text = rng.choice(DEADLINES)
                    raw_message = (
                        f"Здравствуйте! Интересует {summary.lower()}."
                        if not is_draft_empty
                        else "Подскажите, пожалуйста, сколько стоит портрет на металле?"
                    )

                    cur.execute(
                        """
                        INSERT INTO orders (
                            client_id, channel, status, deadline_text, budget,
                            summary, raw_message, photo_url, created_at, updated_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING id
                        """,
                        (
                            client_id,
                            channel,
                            target,
                            deadline_text,
                            budget,
                            summary,
                            raw_message,
                            None,
                            created_at,
                            updated_at,
                        ),
                    )
                    order_id = cur.fetchone()[0]

                    for item in items:
                        cur.execute(
                            """
                            INSERT INTO order_items (order_id, size, people_count, has_pets, has_frame, is_gift, description, price)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                            """,
                            (
                                order_id,
                                item["size"],
                                item["people_count"],
                                item["has_pets"],
                                item["has_frame"],
                                item["is_gift"],
                                item["description"],
                                item["price"],
                            ),
                        )

                    for from_st, to_st, changed_at in history:
                        cur.execute(
                            """
                            INSERT INTO order_status_history (order_id, from_status, to_status, comment, changed_at)
                            VALUES (%s, %s, %s, %s, %s)
                            """,
                            (order_id, from_st, to_st, STAGE_COMMENTS.get(to_st), changed_at),
                        )

            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) FROM orders")
                total = cur.fetchone()[0]

        print(f"[seed] Успешно создано {total} заказов (включая #1043).")
        return total


def main() -> None:
    if os.getenv("AUTO_SEED", "true").strip().lower() == "false":
        print("[seed] AUTO_SEED=false — пропуск сидирования.")
        return

    raw_url = os.getenv("DATABASE_URL", "postgresql://crm:crm@localhost:5432/crm")
    try:
        database_url = normalize_database_url(raw_url)
    except ValueError as exc:
        print(f"[seed] {exc}", file=sys.stderr)
        raise SystemExit(1) from None
    seed_database(database_url)


if __name__ == "__main__":
    main()
