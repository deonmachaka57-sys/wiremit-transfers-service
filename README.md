# Wiremit Transfers Service

The first version of Wiremit's transfers service: customers send money in USD to recipients they have saved. Wiremit charges 3% of the amount (minimum USD 2.00), and the customer pays the amount plus the fee. Amounts must be between USD 10 and USD 1,000.

Built with Node.js 22, Express 5 and PostgreSQL 16, with Jest and Supertest for tests, Docker Compose for running it, and GitHub Actions for CI.

## Where I chose to focus

I focused on **backend and data**.

<!-- TODO (Deon): rewrite this paragraph in your own words. Say why backend and data are your strengths, e.g. your API work on other projects. -->

On the data side, the database protects itself rather than trusting the API: money is stored as `NUMERIC(12,2)`, the amount range, status values and `total = amount + fee` are enforced with `CHECK` constraints, and a composite foreign key guarantees that a transfer's recipient belongs to the same customer who is sending. The queries use indexes designed for them, and "this month" is calculated in Harare time.

On the backend side, all money maths is done in whole cents so floating point can never introduce errors, every input is validated with clear 400 messages, all errors share one JSON shape, and cancelling is a single conditional `UPDATE` so two simultaneous cancels cannot both succeed. The API is tested end to end against a real PostgreSQL database.

## Quick start

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and Git.

```bash
git clone <this repository's URL>
cd wiremit-transfers-service
cp .env.example .env          # then set your own DB_PASSWORD in .env
docker compose up --build
```

The API is now running at http://localhost:3000. The first start creates the database and loads `db/schema.sql` and `db/seed.sql` automatically.

Check it is healthy:

```bash
curl http://localhost:3000/health
# {"status":"ok"}
```

To stop it, press Ctrl+C, or run `docker compose down`.

**Resetting the sample data.** The schema and sample data are only loaded when the database is first created. The sample dates are relative to the time they are loaded, so to start again with fresh data (for example, before a demo), run:

```bash
docker compose down -v
docker compose up --build
```

## Running the tests

With Docker (nothing else to install):

```bash
docker compose run --rm tests
```

Without Docker, with Node.js 20+ and a PostgreSQL server you can reach:

```bash
npm install
DB_HOST=localhost DB_USER=postgres DB_PASSWORD=yourpassword npm test
```

The API tests create and use a separate database called `wiremit_test`, and reload the schema and sample data before every test, so they never touch the data you use for development or demos.

What is tested:

- `tests/fee.test.js`: the fee calculation, including every case from the brief, the USD 2.00 minimum, rounding half a cent up and rejecting invalid amounts.
- `tests/api.test.js`: every endpoint, including invalid input (400), missing transfers and customers (404), cancelling a transfer that is not PENDING (409), two simultaneous cancels, the `?status=` filter, and the health check when the database is down (503).

CI (`.github/workflows/ci.yml`) runs on every push. It runs all tests against a PostgreSQL service, then builds the Docker images, starts the full stack and checks that `/health` responds and that a transfer can be created.

## API

All responses are JSON. Money is returned as strings with two decimal places (for example `"103.00"`) so no precision is lost. Errors always look like `{ "error": "message" }`; validation errors add a `details` list.

**GET /health** returns `{"status":"ok"}`, or 503 if the database cannot be reached.

**POST /transfers** creates a PENDING transfer and returns it with status 201.

```bash
curl -X POST http://localhost:3000/transfers \
  -H "Content-Type: application/json" \
  -d '{"customerId": 1, "recipientId": 1, "amount": 120.50}'
```

```json
{
  "id": 13,
  "customerId": 1,
  "recipientId": 1,
  "amount": "120.50",
  "fee": "3.62",
  "total": "124.12",
  "currency": "USD",
  "status": "PENDING",
  "createdAt": "2026-12-08T09:00:00.000Z",
  "updatedAt": "2026-12-08T09:00:00.000Z"
}
```

It returns 400 if a field is missing or invalid, the amount is outside 10 to 1,000 or has more than 2 decimal places, the customer does not exist, or the recipient does not belong to the customer. For example:

```bash
curl -X POST http://localhost:3000/transfers \
  -H "Content-Type: application/json" \
  -d '{"customerId": 1, "recipientId": 3, "amount": 5000}'
# {"error":"Invalid transfer request","details":["amount must be between 10.00 and 1000.00 USD"]}
```

**GET /transfers/{id}** returns one transfer, or 404.

**PATCH /transfers/{id}/cancel** cancels a PENDING transfer and returns it. It returns 409 if the transfer is not PENDING, and 404 if it does not exist.

```bash
curl -X PATCH http://localhost:3000/transfers/1/cancel
```

**GET /customers/{id}/transfers** lists a customer's transfers, newest first. Add `?status=PENDING` (or PAID, FAILED, CANCELLED) to filter. Returns 404 if the customer does not exist and 400 for an unknown status.

```bash
curl "http://localhost:3000/customers/1/transfers?status=PENDING"
```

On Windows, run these `curl` commands in Git Bash. In PowerShell, use `curl.exe` instead of `curl`.

## Database and queries

- `db/schema.sql` creates the `customers`, `recipients` and `transfers` tables with their keys, constraints and indexes.
- `db/seed.sql` adds 4 customers, 5 recipients and 12 transfers with a mix of statuses and dates. All names and contact details are made up.
- `db/queries.sql` has the three report queries: (a) PENDING transfers older than 1 hour, (b) total amount and fees per customer this month, and (c) customers who have never sent a transfer.

Run the three queries against the running database:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /sql/queries.sql'
```

## Assumptions

- **Currency:** all amounts are in USD. Amounts may have at most 2 decimal places; `10.005` is rejected rather than rounded.
- **Fee rounding:** 3% is rounded to the nearest cent, with half a cent rounding up (3% of 120.50 is 3.615, so the fee is 3.62).
- **Amount limits:** 10.00 and 1,000.00 are both allowed.
- **Unknown customer on POST /transfers:** returns 400, as the brief lists customer checks as invalid input. On `GET /customers/{id}/transfers` an unknown customer returns 404, because the customer is part of the URL.
- **"This month" in query (b):** the calendar month in Harare time (Africa/Harare), not the server's time zone.
- **Which transfers count in query (b):** only PAID ones. FAILED and CANCELLED money never moved, and PENDING transfers can still be cancelled.
- **Query (c):** a customer who has any transfer at all, including a FAILED or CANCELLED one, has "sent a transfer".
- **Authentication:** not part of the brief, so the API has none. A real service would need it (see below).

## Project structure

```
db/                   schema.sql, seed.sql, queries.sql
src/
  server.js           starts the HTTP server
  app.js              Express app: routes and error handling
  transfers.js        database access and business rules
  validation.js       input validation
  fee.js              fee calculation (Task 2)
  db.js               PostgreSQL connection pool, settings from environment variables
  errors.js           HTTP error types
tests/                fee and API tests, plus test database helpers
Dockerfile            multi-stage build: test image and small production image
docker-compose.yml    API, database and tests
.github/workflows/    CI pipeline
```

## What I would do next

<!-- TODO (Deon): review this list and keep the ones you agree with. -->

- **Authentication**, so customers can only see and create their own transfers.
- **Idempotency keys** on `POST /transfers`, so a retried request (for example after a network timeout) cannot create the same transfer twice.
- **Status history:** a `transfer_events` table recording every status change, who made it and when, for audits and support.
- **Database migrations** with a tool such as node-pg-migrate instead of a single schema file, so the schema can change safely once there is real data.
- **Pagination** on `GET /customers/{id}/transfers`.
- **Structured logging and request IDs**, and an OpenAPI description of the API.

## Not finished

<!-- TODO (Deon): list anything you did not finish, or write "Everything in the brief is done." -->