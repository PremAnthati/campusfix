import express from 'express';
import { fileURLToPath } from 'node:url';
import { tickets } from './tickets.js';

export function createApp({ serveClient = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));
  app.use('/api/tickets', tickets);
  app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found.' }));

  if (serveClient) {
    app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
  }

  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body.' });
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ message: err.message, fields: err.fields });
    }
    if (err.name === 'MongooseServerSelectionError' || err.name === 'MongoServerSelectionError') {
      return res.status(503).json({ message: 'Database unavailable. Try again shortly.' });
    }
    console.error(err.name, err.message);
    res.status(500).json({ message: 'Something went wrong. Try again shortly.' });
  });

  return app;
}
