-- Wiremit transfers service: database schema (PostgreSQL)
-- Money is stored as NUMERIC(12,2), never as FLOAT, so cents are exact.
-- Timestamps are TIMESTAMPTZ (stored in UTC, shown in any time zone).

DROP TABLE IF EXISTS transfers;
DROP TABLE IF EXISTS recipients;
DROP TABLE IF EXISTS customers;

CREATE TABLE customers (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name   VARCHAR(150) NOT NULL CHECK (length(trim(full_name)) > 0),
    email       VARCHAR(255) NOT NULL UNIQUE,
    phone       VARCHAR(20),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE recipients (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id  BIGINT       NOT NULL REFERENCES customers (id),
    full_name    VARCHAR(150) NOT NULL CHECK (length(trim(full_name)) > 0),
    phone        VARCHAR(20),
    country_code CHAR(2)      NOT NULL,              -- ISO 3166-1 alpha-2, e.g. ZW
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- Lets transfers reference (recipient, customer) as a pair, see below.
    CONSTRAINT uq_recipient_customer UNIQUE (id, customer_id)
);

CREATE TABLE transfers (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id   BIGINT        NOT NULL REFERENCES customers (id),
    recipient_id  BIGINT        NOT NULL,
    amount        NUMERIC(12,2) NOT NULL,
    fee           NUMERIC(12,2) NOT NULL,
    total         NUMERIC(12,2) NOT NULL,
    status        VARCHAR(10)   NOT NULL DEFAULT 'PENDING',
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),

    -- The recipient must belong to the same customer who is sending.
    -- The database itself refuses a transfer to someone else's recipient.
    CONSTRAINT fk_transfer_recipient_of_customer
        FOREIGN KEY (recipient_id, customer_id)
        REFERENCES recipients (id, customer_id),

    CONSTRAINT chk_status CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),
    CONSTRAINT chk_amount_range CHECK (amount BETWEEN 10.00 AND 1000.00),
    CONSTRAINT chk_fee_minimum CHECK (fee >= 2.00),
    CONSTRAINT chk_total CHECK (total = amount + fee)
);

-- Indexes for the lookups the API and queries.sql make.
CREATE INDEX idx_recipients_customer ON recipients (customer_id);
-- GET /customers/{id}/transfers: filter by customer, newest first.
CREATE INDEX idx_transfers_customer_created ON transfers (customer_id, created_at DESC);
-- Query (a): only PENDING rows are indexed, so the index stays small.
CREATE INDEX idx_transfers_pending_created ON transfers (created_at) WHERE status = 'PENDING';