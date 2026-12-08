// Helpers for tests that need a real PostgreSQL database.
// Tests use their own database (wiremit_test by default) so they never
// touch the data you use for development or the demo.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { createPool } = require('../../src/db');

const TEST_DB_NAME = process.env.DB_NAME_TEST || 'wiremit_test';
const schemaSql = fs.readFileSync(path.join(__dirname, '../../db/schema.sql'), 'utf8');
const seedSql = fs.readFileSync(path.join(__dirname, '../../db/seed.sql'), 'utf8');

function connectionSettings(database) {
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
    database,
  };
}

// Creates the test database if it does not exist yet.
async function ensureTestDatabase() {
  const client = new Client(connectionSettings('postgres'));
  await client.connect();
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB_NAME]);
    if (exists.rowCount === 0) {
      // Database names cannot be passed as $1 parameters, so the name is
      // quoted here. It comes from our own settings, not from user input.
      await client.query(`CREATE DATABASE "${TEST_DB_NAME.replace(/"/g, '""')}"`);
    }
  } finally {
    await client.end();
  }
}

function createTestPool() {
  return createPool({ database: TEST_DB_NAME });
}

// Drops and recreates the tables and loads the sample data,
// so every test starts from the same known state.
async function resetDatabase(pool) {
  await pool.query(schemaSql);
  await pool.query(seedSql);
}

module.exports = { ensureTestDatabase, createTestPool, resetDatabase };