import mongoose from 'mongoose';
import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDatabase } from './db.js';
import { Account } from './accounts.js';
import { LoginAttempt } from './login-limits.js';
import { Session } from './sessions.js';

try {
  await connectDatabase();
  await Promise.all([Account.init(), LoginAttempt.init(), Session.init()]);
  const port = Number(process.env.PORT || 4100);
  const host = process.env.HOST || '127.0.0.1';
  const publicOrigin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
  const server = createApp({ serveClient: true, publicOrigin }).listen(port, host);
  await once(server, 'listening');
  console.log(`CampusFix listening on ${host}:${port}`);

  function shutdown() {
    server.close(async () => {
      await mongoose.disconnect();
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error('CampusFix could not start:', error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
}
