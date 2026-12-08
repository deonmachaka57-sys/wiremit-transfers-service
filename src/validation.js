// Input validation. Each function either returns clean values
// or throws a 400 error with a clear message.
const { toCents } = require('./fee');
const { badRequest } = require('./errors');

const MIN_AMOUNT_CENTS = 1000; // USD 10.00
const MAX_AMOUNT_CENTS = 100000; // USD 1,000.00
const STATUSES = ['PENDING', 'PAID', 'FAILED', 'CANCELLED'];

// An id must be a positive whole number. Path parameters arrive as text
// ("12"), JSON body values as numbers (12); both are accepted.
function isValidId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0;
  if (typeof value === 'string') return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
  return false;
}

function parseId(value, name) {
  if (!isValidId(value)) {
    throw badRequest(`${name} must be a positive whole number`);
  }
  return Number(value);
}

// Validates the body of POST /transfers. Collects every problem at once,
// so the caller can fix them all in one go.
function parseCreateTransfer(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object with customerId, recipientId and amount');
  }

  const problems = [];
  const { customerId, recipientId, amount } = body;

  if (customerId === undefined) problems.push('customerId is required');
  else if (!isValidId(customerId)) problems.push('customerId must be a positive whole number');

  if (recipientId === undefined) problems.push('recipientId is required');
  else if (!isValidId(recipientId)) problems.push('recipientId must be a positive whole number');

  let amountCents;
  if (amount === undefined) {
    problems.push('amount is required');
  } else if (typeof amount !== 'number' && typeof amount !== 'string') {
    problems.push('amount must be a number');
  } else {
    try {
      amountCents = toCents(amount);
      if (amountCents < MIN_AMOUNT_CENTS || amountCents > MAX_AMOUNT_CENTS) {
        problems.push('amount must be between 10.00 and 1000.00 USD');
      }
    } catch {
      problems.push('amount must be a positive number with at most 2 decimal places');
    }
  }

  if (problems.length > 0) {
    throw badRequest('Invalid transfer request', problems);
  }

  return {
    customerId: Number(customerId),
    recipientId: Number(recipientId),
    amountCents,
  };
}

// Optional ?status= filter. Returns undefined when no filter was given.
function parseStatusFilter(value) {
  if (value === undefined) return undefined;
  const status = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!STATUSES.includes(status)) {
    throw badRequest(`status must be one of ${STATUSES.join(', ')}`);
  }
  return status;
}

module.exports = {
  MIN_AMOUNT_CENTS,
  MAX_AMOUNT_CENTS,
  STATUSES,
  parseId,
  parseCreateTransfer,
  parseStatusFilter,
};