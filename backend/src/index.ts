import express from 'express';
import crypto from 'crypto';
import { pool } from './db/pool';
import { errorHandler } from './middleware/errorHandler';
import { startWorkers } from './workers/bookingWorkers';
import authRoutes from './routes/auth';
import resourceRoutes from './routes/resources';
import bookingRoutes from './routes/bookings';
import webhookRoutes from './routes/webhooks';
import adminRoutes from './routes/admin';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// Structured request logging with request_id (NFR-O1)
app.use((req, res, next) => {
  const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
  req.headers['x-request-id'] = requestId;
  res.setHeader('x-request-id', requestId);

  const start = Date.now();
  res.on('finish', () => {
    console.log(
      JSON.stringify({
        level: 'info',
        request_id: requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        duration_ms: Date.now() - start,
      })
    );
  });
  next();
});

// Health endpoint (NFR-O4)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: err instanceof Error ? err.message : 'Unknown',
    });
  }
});

// API v1 routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/resources', resourceRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/webhooks', webhookRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(JSON.stringify({ level: 'info', msg: `BookSlot API running on port ${PORT}` }));
  startWorkers();
});
