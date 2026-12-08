-- (a) PENDING transfers older than 1 hour, with customer and recipient names.
--     Oldest first, because those are the most urgent to look into.
SELECT
    t.id          AS transfer_id,
    c.full_name   AS customer_name,
    r.full_name   AS recipient_name,
    t.amount,
    t.fee,
    t.total,
    t.created_at,
    date_trunc('second', now() - t.created_at) AS pending_for
FROM transfers t
JOIN customers  c ON c.id = t.customer_id
JOIN recipients r ON r.id = t.recipient_id
WHERE t.status = 'PENDING'
  AND t.created_at < now() - interval '1 hour'
ORDER BY t.created_at ASC;


-- (b) Total amount and total fees per customer for this month, highest first.
--     Assumptions (also in the README):
--       * "This month" is the calendar month in Harare time (Africa/Harare),
--         not the server's time zone.
--       * Only PAID transfers count, because FAILED and CANCELLED money
--         never moved and PENDING transfers can still be cancelled.
WITH month_bounds AS (
    SELECT
        date_trunc('month', now() AT TIME ZONE 'Africa/Harare') AT TIME ZONE 'Africa/Harare' AS month_start,
        (date_trunc('month', now() AT TIME ZONE 'Africa/Harare') + interval '1 month') AT TIME ZONE 'Africa/Harare' AS next_month_start
)
SELECT
    c.id         AS customer_id,
    c.full_name  AS customer_name,
    COUNT(*)     AS transfer_count,
    SUM(t.amount) AS total_amount,
    SUM(t.fee)    AS total_fees
FROM transfers t
JOIN customers c ON c.id = t.customer_id
CROSS JOIN month_bounds m
WHERE t.status = 'PAID'
  AND t.created_at >= m.month_start
  AND t.created_at <  m.next_month_start
GROUP BY c.id, c.full_name
ORDER BY total_amount DESC, total_fees DESC;


-- (c) Customers who have never sent a transfer (of any status).
--     NOT EXISTS stops at the first match and, unlike NOT IN,
--     is not tripped up by NULLs.
SELECT
    c.id,
    c.full_name,
    c.email,
    c.created_at
FROM customers c
WHERE NOT EXISTS (
    SELECT 1 FROM transfers t WHERE t.customer_id = c.id
)
ORDER BY c.full_name;