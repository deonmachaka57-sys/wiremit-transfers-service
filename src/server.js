// Starts the HTTP server. Kept apart from app.js so tests can use the app
// without opening a port.
const { createApp } = require('./app');
const { createPool } = require('./db');

const port = Number(process.env.PORT || 3000);
const db = createPool();
const app = createApp({ db });

const server = app.listen(port, () => {
  console.log(`Wiremit transfers service listening on port ${port}`);
});

// Close cleanly when Docker or Ctrl+C stops the process.
function shutdown() {
  server.close(() => db.end().then(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);