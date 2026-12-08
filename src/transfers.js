// Database access and business rules for transfers.
// All SQL uses $1, $2 ... parameters, never string building,
// so user input can never change a query (no SQL injection).
const { calculateFeeCents } = require('./fee');
const { badRequest, notFound, conflict } = require('./errors');

// Formats whole cents as a dollar string for PostgreSQL NUMERIC: 10362 -> "103.62".
function centsToDecimalString(cents) {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

// Turns a database row into the JSON shape the API returns.
// Money stays a string such as "103.00" so no precision is lost.
function toTransferResponse(row) {
  return {
    id: Number(row.id),
    customerId: Number(row.customer_id),
    recipientId: Number(row.recipient_id),
    amount: row.amount,
    fee: row.fee,
    total: row.total,
    currency: 'USD',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const TRANSFER_COLUMNS = 'id, customer_id, recipient_id, amount, fee, total, status, created_at, updated_at';

async function customerExists(db, customerId) {
  const result = await db.query('SELECT 1 FROM customers WHERE id = $1', [customerId]);
  return result.rowCount > 0;
}

async function createTransfer(db, { customerId, recipientId, amountCents }) {
  if (!(await customerExists(db, customerId))) {
    throw badRequest(`Customer ${customerId} does not exist`);
  }

  const recipient = await db.query(
    'SELECT 1 FROM recipients WHERE id = $1 AND customer_id = $2',
    [recipientId, customerId]
  );
  if (recipient.rowCount === 0) {
    throw badRequest(`Recipient ${recipientId} does not exist or does not belong to customer ${customerId}`);
  }

  const feeCents = calculateFeeCents(amountCents);
  const totalCents = amountCents + feeCents;

  try {
    const result = await db.query(
      `INSERT INTO transfers (customer_id, recipient_id, amount, fee, total, status)
       VALUES ($1, $2, $3, $4, $5, 'PENDING')
       RETURNING ${TRANSFER_COLUMNS}`,
      [
        customerId,
        recipientId,
        centsToDecimalString(amountCents),
        centsToDecimalString(feeCents),
        centsToDecimalString(totalCents),
      ]
    );
    return toTransferResponse(result.rows[0]);
  } catch (err) {
    // 23503 = foreign key violation: the customer or recipient was deleted
    // between our checks and the insert. The database still protects us.
    if (err.code === '23503') {
      throw badRequest('Customer or recipient no longer exists');
    }
    throw err;
  }
}

async function getTransfer(db, id) {
  const result = await db.query(`SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE id = $1`, [id]);
  if (result.rowCount === 0) {
    throw notFound(`Transfer ${id} not found`);
  }
  return toTransferResponse(result.rows[0]);
}

async function cancelTransfer(db, id) {
  // One statement that only matches PENDING transfers, so two cancel
  // requests at the same moment cannot both succeed.
  const result = await db.query(
    `UPDATE transfers
        SET status = 'CANCELLED', updated_at = now()
      WHERE id = $1 AND status = 'PENDING'
      RETURNING ${TRANSFER_COLUMNS}`,
    [id]
  );
  if (result.rowCount === 1) {
    return toTransferResponse(result.rows[0]);
  }

  // Nothing was updated: find out whether the transfer is missing or not PENDING.
  const existing = await db.query('SELECT status FROM transfers WHERE id = $1', [id]);
  if (existing.rowCount === 0) {
    throw notFound(`Transfer ${id} not found`);
  }
  throw conflict(`Transfer ${id} cannot be cancelled because its status is ${existing.rows[0].status}`);
}

async function listCustomerTransfers(db, customerId, status) {
  if (!(await customerExists(db, customerId))) {
    throw notFound(`Customer ${customerId} not found`);
  }

  const params = [customerId];
  let sql = `SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE customer_id = $1`;
  if (status) {
    params.push(status);
    sql += ' AND status = $2';
  }
  // id breaks ties when two transfers have the same created_at.
  sql += ' ORDER BY created_at DESC, id DESC';

  const result = await db.query(sql, params);
  return result.rows.map(toTransferResponse);
}

module.exports = {
  centsToDecimalString,
  createTransfer,
  getTransfer,
  cancelTransfer,
  listCustomerTransfers,
};