// PostgreSQL connection pool. All settings come from environment variables,
// so no passwords are written in the code (see .env.example).
const { Pool } = require('pg');

function createPool(overrides = {}) {
  return new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'wiremit',
    max: 10,
    // Fail fast instead of hanging if the database cannot be reached.
    connectionTimeoutMillis: 3000,
    ...overrides,
  });
}

module.exports = { createPool };