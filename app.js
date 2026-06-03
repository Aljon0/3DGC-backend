import express        from 'express';
import cors           from 'cors';
import helmet         from 'helmet';
import morgan         from 'morgan';
import 'dotenv/config';

// Route imports — filled in as we build each module
import userRoutes      from './routes/user.routes.js';
import orderRoutes     from './routes/order.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import designRoutes    from './routes/design.routes.js';
import chatRoutes      from './routes/chat.routes.js';
import settingsRoutes  from './routes/settings.routes.js';
import reportRoutes    from './routes/report.routes.js';

const app = express();

// ── Security Headers ─────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ─────────────────────────────────────────────────────────────────────
// Only your React frontend is allowed to call this API
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman)
    if (!origin) return callback(null, true);

    const allowed = [
      process.env.CORS_ORIGIN,
      'http://localhost:3000',
      'http://localhost:5173',
      'http://localhost:4173',
    ].filter(Boolean);

    if (allowed.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
  methods:     ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ── Body Parsing ─────────────────────────────────────────────────────────────
// 10mb limit to accommodate base64 snapshot strings at checkout
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Request Logging ──────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ── Health Check ─────────────────────────────────────────────────────────────
// Used by deployment platforms (Railway, Render, etc.) to verify the server is up
app.get('/health', (req, res) => {
  res.status(200).json({
    status:  'ok',
    service: 'Double Seven API',
    env:     process.env.NODE_ENV,
    ts:      new Date().toISOString(),
  });
});

// ── API Routes ───────────────────────────────────────────────────────────────
// Mount user routes under both prefixes
app.use('/api/users', userRoutes);   // /api/users/sync, /api/users/me
app.use('/api/admin', userRoutes);   // /api/admin/users, /api/admin/users/:id/ban
app.use('/api/orders',    orderRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/designs',   designRoutes);
app.use('/api/chat',      chatRoutes);
app.use('/api/settings',  settingsRoutes);
app.use('/api/reports',   reportRoutes);

// ── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ── Global Error Handler ─────────────────────────────────────────────────────
// Express requires 4 parameters for error handlers (err, req, res, next)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`[ERROR] ${req.method} ${req.path}:`, err);

  // Multer file size/type errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large' });
  }
  if (err.code === 'INVALID_FILE_TYPE') {
    return res.status(415).json({ error: err.message });
  }

  const status  = err.statusCode || err.status || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message;

  res.status(status).json({ error: message });
});

export default app;