// API tests. They run the real Express app against a real PostgreSQL
// test database, loaded with db/schema.sql and db/seed.sql before each test.
//
// Sample data used below (see db/seed.sql):
//   customer 1 owns recipients 1 and 2; customer 2 owns recipient 3;
//   customer 4 has never sent a transfer.
//   transfer 1 is PENDING, transfer 5 is PAID, transfer 10 is CANCELLED.
const request = require('supertest');
const { createApp } = require('../src/app');
const { createPool } = require('../src/db');
const { ensureTestDatabase, createTestPool, resetDatabase } = require('./helpers/testDb');

let pool;
let app;

beforeAll(async () => {
  await ensureTestDatabase();
  pool = createTestPool();
  app = createApp({ db: pool });
});

beforeEach(async () => {
  await resetDatabase(pool);
});

afterAll(async () => {
  await pool.end();
});

describe('GET /health', () => {
  test('returns ok when the database is reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('returns 503 when the database cannot be reached', async () => {
    // A pool pointing at a port where nothing is listening.
    const deadPool = createPool({ port: 1, connectionTimeoutMillis: 500 });
    const res = await request(createApp({ db: deadPool })).get('/health');
    await deadPool.end();

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
  });
});

describe('POST /transfers', () => {
  test('creates a PENDING transfer with the correct fee and total', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 2, amount: 120.5 });

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/transfers/${res.body.id}`);
    expect(res.body).toMatchObject({
      customerId: 1,
      recipientId: 2,
      amount: '120.50',
      fee: '3.62',
      total: '124.12',
      currency: 'USD',
      status: 'PENDING',
    });

    // It was really saved.
    const saved = await request(app).get(`/transfers/${res.body.id}`);
    expect(saved.status).toBe(200);
    expect(saved.body.total).toBe('124.12');
  });

  test('applies the USD 2.00 minimum fee', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 1, amount: 10 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amount: '10.00', fee: '2.00', total: '12.00' });
  });

  test('accepts the largest allowed amount, 1000.00', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 1, amount: '1000.00' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ fee: '30.00', total: '1030.00' });
  });

  test.each([
    ['below the minimum', 9.99],
    ['above the maximum', 1000.01],
    ['zero', 0],
    ['negative', -50],
    ['more than 2 decimal places', 10.005],
    ['not a number', 'ten'],
    ['a boolean', true],
  ])('returns 400 when amount is %s', async (_, amount) => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 1, amount });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid transfer request');
    expect(res.body.details[0]).toMatch(/amount/);
  });

  test('returns 400 listing every missing field', async () => {
    const res = await request(app).post('/transfers').send({});

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([
      'customerId is required',
      'recipientId is required',
      'amount is required',
    ]);
  });

  test('returns 400 for ids that are not positive whole numbers', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 'abc', recipientId: 1.5, amount: 50 });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([
      'customerId must be a positive whole number',
      'recipientId must be a positive whole number',
    ]);
  });

  test('returns 400 when the customer does not exist', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 999, recipientId: 1, amount: 50 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Customer 999 does not exist');
  });

  test("returns 400 when the recipient belongs to another customer", async () => {
    // Recipient 3 belongs to customer 2, not customer 1.
    const res = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 3, amount: 50 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Recipient 3 does not exist or does not belong to customer 1');
  });

  test('returns 400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/transfers')
      .set('Content-Type', 'application/json')
      .send('{"customerId": 1,');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Request body must be valid JSON');
  });

  test('does not save anything when the request is invalid', async () => {
    const before = await pool.query('SELECT COUNT(*) FROM transfers');
    await request(app).post('/transfers').send({ customerId: 1, recipientId: 1, amount: 5 });
    const after = await pool.query('SELECT COUNT(*) FROM transfers');

    expect(after.rows[0].count).toBe(before.rows[0].count);
  });
});

describe('GET /transfers/:id', () => {
  test('returns the transfer', async () => {
    const res = await request(app).get('/transfers/1');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: 1, customerId: 1, recipientId: 1, status: 'PENDING' });
  });

  test('returns 404 when the transfer does not exist', async () => {
    const res = await request(app).get('/transfers/9999');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Transfer 9999 not found');
  });

  test('returns 400 when the id is not a number', async () => {
    const res = await request(app).get('/transfers/abc');
    expect(res.status).toBe(400);
  });
});

describe('PATCH /transfers/:id/cancel', () => {
  test('cancels a PENDING transfer', async () => {
    const res = await request(app).patch('/transfers/1/cancel');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('CANCELLED');

    const saved = await request(app).get('/transfers/1');
    expect(saved.body.status).toBe('CANCELLED');
  });

  test('returns 409 when the transfer is already PAID', async () => {
    const res = await request(app).patch('/transfers/5/cancel');

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Transfer 5 cannot be cancelled because its status is PAID');
  });

  test('returns 409 when cancelling the same transfer twice', async () => {
    await request(app).patch('/transfers/1/cancel');
    const res = await request(app).patch('/transfers/1/cancel');

    expect(res.status).toBe(409);
  });

  test('only one of two simultaneous cancels succeeds', async () => {
    const results = await Promise.all([
      request(app).patch('/transfers/1/cancel'),
      request(app).patch('/transfers/1/cancel'),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  test('returns 404 when the transfer does not exist', async () => {
    const res = await request(app).patch('/transfers/9999/cancel');
    expect(res.status).toBe(404);
  });
});

describe('GET /customers/:id/transfers', () => {
  test("lists a customer's transfers, newest first", async () => {
    const res = await request(app).get('/customers/1/transfers');

    expect(res.status).toBe(200);
    expect(res.body.length).toBe(5);
    expect(res.body.every((t) => t.customerId === 1)).toBe(true);

    const times = res.body.map((t) => new Date(t.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test('filters by status', async () => {
    const res = await request(app).get('/customers/1/transfers?status=PENDING');

    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
    expect(res.body.every((t) => t.status === 'PENDING')).toBe(true);
  });

  test('accepts the status filter in lower case', async () => {
    const res = await request(app).get('/customers/1/transfers?status=paid');

    expect(res.status).toBe(200);
    expect(res.body.every((t) => t.status === 'PAID')).toBe(true);
  });

  test('returns 400 for an unknown status', async () => {
    const res = await request(app).get('/customers/1/transfers?status=DONE');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('status must be one of PENDING, PAID, FAILED, CANCELLED');
  });

  test('returns an empty list for a customer with no transfers', async () => {
    const res = await request(app).get('/customers/4/transfers');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  test('returns 404 when the customer does not exist', async () => {
    const res = await request(app).get('/customers/999/transfers');
    expect(res.status).toBe(404);
  });
});

describe('unknown routes', () => {
  test('return 404 with a JSON error', async () => {
    const res = await request(app).get('/nope');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Route GET /nope not found');
  });
});