-- SQL Views для BI-дашбордов (Metabase), дублирующие аналитические отчёты из db/analytics.sql.
-- Источник истины: SPEC.md (раздел 4). Применяются идемпотентно при старте бэкенда.

CREATE OR REPLACE VIEW v_monthly_revenue AS
WITH first_paid AS (
    SELECT
        h.order_id,
        MIN(h.changed_at) AS paid_at
    FROM order_status_history h
    WHERE h.to_status = 'Оплачен'
    GROUP BY h.order_id
),
order_totals AS (
    SELECT
        order_id,
        COALESCE(SUM(price), 0) AS order_total
    FROM order_items
    GROUP BY order_id
)
SELECT
    TO_CHAR(fp.paid_at AT TIME ZONE 'UTC', 'YYYY-MM') AS month,
    COUNT(o.id)::INT AS orders_count,
    COALESCE(SUM(COALESCE(ot.order_total, 0)), 0)::NUMERIC(12, 2) AS revenue
FROM first_paid fp
JOIN orders o ON o.id = fp.order_id
LEFT JOIN order_totals ot ON ot.order_id = o.id
WHERE o.status <> 'Отменён'
GROUP BY TO_CHAR(fp.paid_at AT TIME ZONE 'UTC', 'YYYY-MM')
ORDER BY month ASC;

CREATE OR REPLACE VIEW v_status_funnel AS
WITH stages(status, step_order) AS (
    VALUES
        ('Новая заявка', 1),
        ('Ждём фото', 2),
        ('Макет на согласовании', 3),
        ('Оплачен', 4),
        ('В производстве', 5),
        ('Отправлен', 6),
        ('Получен', 7),
        ('Отменён', 8)
)
SELECT
    s.status,
    s.step_order::INT AS step_order,
    COUNT(DISTINCT h.order_id)::INT AS orders_count
FROM stages s
LEFT JOIN order_status_history h ON h.to_status = s.status
GROUP BY s.status, s.step_order
ORDER BY s.step_order ASC;

CREATE OR REPLACE VIEW v_channel_metrics AS
WITH channels(channel, sort_order) AS (
    VALUES
        ('Telegram', 1),
        ('WhatsApp', 2),
        ('сайт', 3),
        ('VK', 4)
),
paid_order_ids AS (
    SELECT DISTINCT order_id
    FROM order_status_history
    WHERE to_status = 'Оплачен'
),
order_totals AS (
    SELECT
        order_id,
        COALESCE(SUM(price), 0) AS order_total
    FROM order_items
    GROUP BY order_id
),
enriched_orders AS (
    SELECT
        o.id,
        o.channel,
        (p.order_id IS NOT NULL AND o.status <> 'Отменён') AS is_paid,
        COALESCE(ot.order_total, 0) AS order_total
    FROM orders o
    LEFT JOIN paid_order_ids p ON p.order_id = o.id
    LEFT JOIN order_totals ot ON ot.order_id = o.id
)
SELECT
    ch.channel,
    COUNT(eo.id)::INT AS total_orders,
    COUNT(eo.id) FILTER (WHERE eo.is_paid)::INT AS paid_orders,
    COALESCE(
        ROUND(
            (COUNT(eo.id) FILTER (WHERE eo.is_paid))::NUMERIC * 100.0
            / NULLIF(COUNT(eo.id), 0),
            2
        ),
        0
    )::NUMERIC(10, 2) AS conversion_rate_pct,
    COALESCE(
        ROUND(
            AVG(eo.order_total) FILTER (WHERE eo.is_paid),
            2
        ),
        0
    )::NUMERIC(12, 2) AS avg_check
FROM channels ch
LEFT JOIN enriched_orders eo ON eo.channel = ch.channel
GROUP BY ch.channel, ch.sort_order
ORDER BY ch.sort_order ASC;

CREATE OR REPLACE VIEW v_avg_payment_to_shipping AS
WITH stage_times AS (
    SELECT
        order_id,
        MIN(changed_at) FILTER (WHERE to_status = 'Оплачен') AS paid_at,
        MIN(changed_at) FILTER (WHERE to_status = 'Отправлен') AS shipped_at
    FROM order_status_history
    WHERE to_status IN ('Оплачен', 'Отправлен')
    GROUP BY order_id
)
SELECT
    ROUND(
        AVG(EXTRACT(EPOCH FROM (shipped_at - paid_at)) / 86400.0)::NUMERIC,
        2
    ) AS avg_days,
    COUNT(*)::INT AS sample_size
FROM stage_times
WHERE paid_at IS NOT NULL
  AND shipped_at IS NOT NULL
  AND shipped_at >= paid_at;

CREATE OR REPLACE VIEW v_stuck_orders AS
WITH last_status_change AS (
    SELECT
        order_id,
        MAX(changed_at) AS status_since
    FROM order_status_history
    GROUP BY order_id
),
order_totals AS (
    SELECT
        order_id,
        COALESCE(SUM(price), 0) AS total_amount
    FROM order_items
    GROUP BY order_id
)
SELECT
    o.id::INT AS order_id,
    c.name AS client_name,
    o.channel,
    o.status,
    lsc.status_since,
    ROUND((EXTRACT(EPOCH FROM (NOW() - lsc.status_since)) / 86400.0)::NUMERIC, 1) AS days_in_status,
    COALESCE(ot.total_amount, 0)::NUMERIC(12, 2) AS total_amount
FROM orders o
JOIN clients c ON c.id = o.client_id
JOIN last_status_change lsc ON lsc.order_id = o.id
LEFT JOIN order_totals ot ON ot.order_id = o.id
WHERE o.status NOT IN ('Получен', 'Отменён')
  AND (NOW() - lsc.status_since) > INTERVAL '5 days'
ORDER BY days_in_status DESC, o.id ASC;
