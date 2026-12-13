require('dotenv').config();
const express = require('express');
const cors = require('cors');
const prisma = require('./prisma/client');
const { HttpError } = require('./lib/http');
const { requireAuth } = require('./lib/auth');
const { loadOrgContext } = require('./lib/rbac');

const app = express();

// CORS_ORIGIN can be a comma-separated allow-list; defaults to allowing any origin in development.
const corsOrigins = process.env.CORS_ORIGIN?.split(',').map((o) => o.trim()).filter(Boolean);
app.use(cors(corsOrigins?.length ? { origin: corsOrigins } : undefined));
app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => {
  res.send('Taxis (Church Management System) Backend is running!');
});

// --- Public + account routes ---
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/public').router);

// --- Tenant-scoped routes: authenticated AND verified member of :slug ---
const orgScope = express.Router({ mergeParams: true });
orgScope.use(requireAuth, loadOrgContext);
orgScope.use('/groups', require('./routes/groups'));
orgScope.use('/events', require('./routes/events'));
orgScope.use('/announcements', require('./routes/announcements'));
orgScope.use('/households', require('./routes/households'));
orgScope.use('/ai', require('./routes/ai'));
orgScope.use('/', require('./routes/org'));
app.use('/api/orgs/:slug', orgScope);

// Unknown route
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// Global error handler (Express 5 forwards errors thrown in async handlers here)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err.code === 'P2002') {
    return res.status(409).json({ error: 'A record with these values already exists' });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ error: 'Record not found' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Taxis Server is bringing order to port ${PORT}`);
});

// Close DB connections cleanly on Ctrl+C / nodemon restarts.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => prisma.$disconnect().finally(() => process.exit(0)));
  });
}
