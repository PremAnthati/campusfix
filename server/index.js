import mongoose from 'mongoose';
import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDatabase } from './db.js';

try {
  await connectDatabase();
  const port = Number(process.env.PORT || 4100);
  const server = createApp({ serveClient: true }).listen(port, '127.0.0.1');
  await once(server, 'listening');
  console.log(`CampusFix listening on http://127.0.0.1:${port}`);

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
