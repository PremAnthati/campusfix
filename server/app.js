import express from 'express';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { createAuth, sameOrigin } from './auth.js';
import { tickets } from './tickets.js';

export function createApp({ serveClient = false, publicOrigin = process.env.APP_ORIGIN } = {}) {
  const secure = publicOrigin ? new URL(publicOrigin).protocol === 'https:' : false;
  if (process.env.NODE_ENV === 'production' && !secure) {
    throw new Error('Set APP_ORIGIN to the public HTTPS origin in production.');
  }
  const app = express();
  if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY);
  const auth = createAuth({ secure });
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', sameOrigin(publicOrigin ? new URL(publicOrigin).origin : undefined));
  app.use('/api', express.json({ limit: '16kb' }));
  app.get('/api/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable' });
  });
  app.use('/api/auth', auth.routes);
  app.use('/api/tickets', auth.requireUser, tickets);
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
