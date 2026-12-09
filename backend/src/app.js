import express from 'express';
import cors from 'cors';
import { createInvoiceRouter } from './routes/invoiceRoutes.js';

const LOCALHOST_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function createApp({
  invoiceRepository,
  extractionService,
  corsOrigins = ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:4173', 'http://localhost:4200']
}) {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || corsOrigins.includes(origin) || LOCALHOST_ORIGIN_RE.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept']
    })
  );

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/invoices', createInvoiceRouter({ invoiceRepository, extractionService }));

  return app;
}
