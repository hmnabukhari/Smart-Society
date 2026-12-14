import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './backend/config/db';
import { ensureSeedData } from './backend/utils/seedData';
import authRoutes from './backend/routes/authRoutes';
import { residentRouter, unitRouter } from './backend/routes/residentUnitRoutes';
import { categoryRouter, vendorRouter } from './backend/routes/vendorCategoryRoutes';
import bookingRoutes from './backend/routes/bookingRoutes';
import { complaintRouter, departmentRouter } from './backend/routes/complaintDepartmentRoutes';
import {
  aiRouter,
  analyticsRouter,
  doctorRouter,
  gymRouter,
  reviewRouter,
  tutorRouter,
} from './backend/routes/communityAnalyticsAiRoutes';
import { errorHandler, notFoundHandler } from './backend/middleware/errorMiddleware';
import chatwootRoutes from './backend/routes/chatwootRoutes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let isDbReady = false;
let dbInitError: string | null = null;
let readyPromise: Promise<void> | null = null;

function initDatabase(): Promise<void> {
  if (isDbReady) {
    return Promise.resolve();
  }
  if (!readyPromise) {
    readyPromise = (async () => {
      await connectDB();
      await ensureSeedData();
      isDbReady = true;
      dbInitError = null;
    })().catch((err) => {
      dbInitError = err instanceof Error ? err.message : String(err);
      console.error('Database initialization error:', err);
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function startServer(): Promise<void> {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.APP_URL) {
    allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  }
  if (process.env.FRONTEND_URL) {
    for (const origin of process.env.FRONTEND_URL.split(',')) {
      const cleaned = origin.trim().replace(/\/$/, '');
      if (cleaned) allowedOrigins.add(cleaned);
    }
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/$/, '');
        if (
          allowedOrigins.has(normalized) ||
          normalized.endsWith('.run.app') ||
          normalized.endsWith('.vercel.app') ||
          normalized.endsWith('.netlify.app')
        ) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  // Health endpoint responds immediately so container startup probes pass
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SmartSociety API',
      dbReady: isDbReady,
      ...(dbInitError ? { dbInitError } : {}),
    });
  });

  // Ensure DB and seed data are ready before handling any API request
  app.use('/api', async (_req, res, next) => {
    try {
      await initDatabase();
      next();
    } catch {
      res.status(503).json({
        success: false,
        message: 'Database is still initializing. Please try again in a few seconds.',
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/residents', residentRouter);
  app.use('/api/units', unitRouter);
  app.use('/api/categories', categoryRouter);
  app.use('/api/vendors', vendorRouter);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/complaints', complaintRouter);
  app.use('/api/departments', departmentRouter);
  app.use('/api/reviews', reviewRouter);
  app.use('/api/doctors', doctorRouter);
  app.use('/api/tutors', tutorRouter);
  app.use('/api/gyms', gymRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/chatwoot', chatwootRoutes);

  app.use('/api/*', notFoundHandler);

  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;
  let viteInitPromise: Promise<express.RequestHandler> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const getViteMiddlewares = (): Promise<express.RequestHandler> => {
      if (viteServer) {
        return Promise.resolve(viteServer.middlewares);
      }
      if (!viteInitPromise) {
        viteInitPromise = import('vite')
          .then(({ createServer: createViteServer }) =>
            createViteServer({
              server: { middlewareMode: true },
              appType: 'spa',
            })
          )
          .then((vite) => {
            viteServer = vite;
            return vite.middlewares;
          });
      }
      return viteInitPromise;
    };

    app.use(async (req, res, next) => {
      try {
        const middlewares = await getViteMiddlewares();
        middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });

    // Start warming up Vite immediately after port binds
    setImmediate(() => {
      void getViteMiddlewares().catch((err) => {
        console.error('Vite dev middleware initialization failed:', err);
      });
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexFile = path.join(distPath, 'index.html');
    if (fs.existsSync(indexFile)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(indexFile);
      });
    } else {
      app.get('/', (_req, res) => {
        res.json({ status: 'ok', service: 'SmartSociety Backend API' });
      });
    }
  }

  app.use(errorHandler);

  // Bind port immediately so dev & Cloud Run startup probes succeed without waiting on Vite/DB setup
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartSociety server running on http://localhost:${PORT}`);
    void initDatabase().catch(() => {
      // Logged inside initDatabase; incoming API requests will retry
    });
  });

  const shutdown = async () => {
    server.close(async () => {
      if (viteServer) {
        await viteServer.close().catch(() => {});
      }
      const { disconnectDB } = await import('./backend/config/db');
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

startServer().catch((err) => {
  console.error('Failed to start SmartSociety server:', err);
  process.exit(1);
});
