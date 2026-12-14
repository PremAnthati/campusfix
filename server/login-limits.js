import { createHash } from 'node:crypto';
import mongoose from 'mongoose';

const windowMs = 15 * 60 * 1000;
const schema = new mongoose.Schema({
  _id: String,
  count: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export const LoginAttempt = mongoose.model('LoginAttempt', schema);

async function increment(scope, key, until) {
  const digest = createHash('sha256').update(key).digest('hex');
  const _id = `${scope}:${until}:${digest}`;
  const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(until) } };
  try {
    return await LoginAttempt.findOneAndUpdate({ _id }, update, { upsert: true, returnDocument: 'after' });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return LoginAttempt.findOneAndUpdate({ _id }, update, { returnDocument: 'after' });
  }
}

export async function loginLimit(req, res, next) {
  const now = Date.now();
  const until = (Math.floor(now / windowMs) + 1) * windowMs;
  const ip = await increment('ip', req.ip || req.socket.remoteAddress || 'unknown', until);
  const email = res.locals.loginEmail;
  const account = ip.count <= 25 && email ? await increment('account', email, until) : null;

  if (ip.count > 25 || account?.count > 8) {
    res.set('Retry-After', String(Math.max(1, Math.ceil((until - Date.now()) / 1000))));
    return res.status(429).json({ message: 'Too many sign-in attempts. Try again later.' });
  }
  next();
}
