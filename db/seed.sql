-- Sample data. All names, emails and phone numbers are made up.
-- Run on a fresh database after schema.sql, so ids start at 1.
-- Dates are relative to now(), so the queries in queries.sql
-- always return results whenever the seed is loaded.
-- Fees follow the rule: 3% of amount rounded to cents, minimum 2.00.

INSERT INTO customers (full_name, email, phone) VALUES
    ('Tendai Moyo',   'tendai.moyo@example.com',   '+263771000001'),  -- id 1
    ('Rudo Chikore',  'rudo.chikore@example.com',  '+263771000002'),  -- id 2
    ('Farai Ncube',   'farai.ncube@example.com',   '+263771000003'),  -- id 3
    ('Nyasha Dube',   'nyasha.dube@example.com',   '+263771000004');  -- id 4 (has never sent a transfer)

INSERT INTO recipients (customer_id, full_name, phone, country_code) VALUES
    (1, 'Chipo Moyo',     '+263772000001', 'ZW'),  -- id 1
    (1, 'Tatenda Moyo',   '+27820000002',  'ZA'),  -- id 2
    (2, 'Kudzai Chikore', '+263772000003', 'ZW'),  -- id 3
    (3, 'Sipho Ncube',    '+263772000004', 'ZW'),  -- id 4
    (4, 'Blessing Dube',  '+263772000005', 'ZW');  -- id 5

INSERT INTO transfers (customer_id, recipient_id, amount, fee, total, status, created_at, updated_at) VALUES
    -- PENDING and older than 1 hour (should appear in query a)
    (1, 1,  100.00,  3.00,  103.00, 'PENDING',   now() - interval '3 hours',  now() - interval '3 hours'),
    (2, 3,   66.67,  2.00,   68.67, 'PENDING',   now() - interval '5 hours',  now() - interval '5 hours'),
    (3, 4,   75.00,  2.25,   77.25, 'PENDING',   now() - interval '2 days',   now() - interval '2 days'),
    -- PENDING but only 30 minutes old (should NOT appear in query a)
    (1, 2,  250.00,  7.50,  257.50, 'PENDING',   now() - interval '30 minutes', now() - interval '30 minutes'),
    -- Recent PAID, FAILED and CANCELLED transfers
    (1, 1, 1000.00, 30.00, 1030.00, 'PAID',      now() - interval '1 day',    now() - interval '1 day'),
    (2, 3,  500.00, 15.00,  515.00, 'PAID',      now() - interval '6 hours',  now() - interval '6 hours'),
    (3, 4,   10.00,  2.00,   12.00, 'PAID',      now() - interval '2 hours',  now() - interval '2 hours'),
    (1, 2,   50.00,  2.00,   52.00, 'FAILED',    now() - interval '2 days',   now() - interval '2 days'),
    (2, 3,   45.00,  2.00,   47.00, 'FAILED',    now() - interval '4 hours',  now() - interval '4 hours'),
    (2, 3,  120.50,  3.62,  124.12, 'CANCELLED', now() - interval '1 day',    now() - interval '1 day'),
    -- Last month (should NOT count in query b)
    (1, 1,  300.00,  9.00,  309.00, 'PAID', date_trunc('month', now()) - interval '10 days', date_trunc('month', now()) - interval '10 days'),
    (3, 4,  200.00,  6.00,  206.00, 'PAID', date_trunc('month', now()) - interval '3 days',  date_trunc('month', now()) - interval '3 days');