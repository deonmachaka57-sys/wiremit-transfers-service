// Builds the Express app. The database pool is passed in, so tests
// can give the app a test database without starting a real server.
const express = require('express');
const { HttpError } = require('./errors');
const { parseId, parseCreateTransfer, parseStatusFilter } = require('./validation');
const transfers = require('./transfers');

function createApp({ db }) {
  const app = express();
  app.use(express.json());

  app.get('/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      res.status(503).json({ status: 'error', error: 'Database is unreachable' });
    }
  });

  // Express 5 passes errors thrown in async handlers to the error handler below.
  app.post('/transfers', async (req, res) => {
    const input = parseCreateTransfer(req.body);
    const transfer = await transfers.createTransfer(db, input);
    res.status(201).location(`/transfers/${transfer.id}`).json(transfer);
  });

  app.get('/transfers/:id', async (req, res) => {
    const id = parseId(req.params.id, 'Transfer id');
    res.json(await transfers.getTransfer(db, id));
  });

  app.patch('/transfers/:id/cancel', async (req, res) => {
    const id = parseId(req.params.id, 'Transfer id');
    res.json(await transfers.cancelTransfer(db, id));
  });

  app.get('/customers/:id/transfers', async (req, res) => {
    const customerId = parseId(req.params.id, 'Customer id');
    const status = parseStatusFilter(req.query.status);
    res.json(await transfers.listCustomerTransfers(db, customerId, status));
  });

  // Any other route.
  app.use((req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
  });

  // Every error goes through here, so all error responses have the same shape:
  // { "error": "message" } plus "details" for validation problems.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      const body = { error: err.message };
      if (err.details) body.details = err.details;
      return res.status(err.status).json(body);
    }
    // Malformed JSON in the request body.
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };