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
import whatsappRoutes from './backend/routes/whatsappRoutes';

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

function resolveDistDir(): string | null {
  const candidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(__dirname, '..', 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return null;
}

async function startServer(): Promise<void> {
  const app = express();
  const rawPort = process.env.PORT?.trim();
  const numericPort = rawPort && /^\d+$/.test(rawPort) ? Number(rawPort) : null;
  const listenTarget: string | number = numericPort ?? (rawPort || 3000);
  const isBundledServer =
    __filename.endsWith(`${path.sep}dist-server${path.sep}server.mjs`) ||
    __filename.endsWith('/dist-server/server.mjs');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.argv.includes('--prod') ||
    Boolean(process.env.WEBSITE_SITE_NAME) ||
    isBundledServer;

  app.disable('x-powered-by');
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
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      const normalized = origin.replace(/\/$/, '');
      const requestHost = (req.get('x-forwarded-host') || req.get('host') || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      let isSameOrigin = false;
      try {
        const parsedOrigin = new URL(normalized);
        isSameOrigin = Boolean(requestHost && parsedOrigin.host.toLowerCase() === requestHost);
      } catch {
        isSameOrigin = false;
      }

      const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized);

      if (
        isSameOrigin ||
        isLocalhost ||
        allowedOrigins.has(normalized) ||
        normalized.endsWith('.azurewebsites.net') ||
        normalized.endsWith('.run.app') ||
        normalized.endsWith('.vercel.app') ||
        normalized.endsWith('.netlify.app')
      ) {
        callback(null, { origin: true, credentials: true });
      } else {
        callback(null, { origin: false });
      }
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
  app.use('/api/whatsapp', whatsappRoutes);

  app.use('/api/*', notFoundHandler);

  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;
  let viteInitPromise: Promise<express.RequestHandler> | null = null;

  if (!isProduction) {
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
    const distPath = resolveDistDir();
    if (distPath) {
      const indexFile = path.join(distPath, 'index.html');
      app.use(
        '/assets',
        express.static(path.join(distPath, 'assets'), {
          maxAge: '1y',
          immutable: true,
          fallthrough: false,
        })
      );
      app.use(
        express.static(distPath, {
          index: false,
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexFile);
      });
    } else {
      console.error('Production frontend build missing: dist/index.html was not found.');
      app.get('*', (_req, res) => {
        res.status(503).json({
          status: 'error',
          service: 'SmartSociety Production Server',
          message: 'Frontend build (dist/index.html) not found. Run "npm run build" before starting.',
        });
      });
    }
  }

  app.use(errorHandler);

  // Bind port or Windows iisnode named pipe immediately so startup probes pass
  const onListening = () => {
    const listenLabel =
      typeof listenTarget === 'number' ? `http://localhost:${listenTarget}` : listenTarget;
    console.log(
      `SmartSociety server running on ${listenLabel} (mode=${isProduction ? 'production' : 'development'})`
    );
    void initDatabase().catch(() => {
      // Logged inside initDatabase; incoming API requests will retry
    });
  };

  const server =
    typeof listenTarget === 'number'
      ? app.listen(listenTarget, '0.0.0.0', onListening)
      : app.listen(listenTarget, onListening);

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
