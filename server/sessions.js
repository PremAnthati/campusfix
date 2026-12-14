import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

const idleMs = 30 * 60 * 1000;
const lifetimeMs = 8 * 60 * 60 * 1000;
const schema = new mongoose.Schema({
  _id: String,
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  absoluteExpiry: { type: Date, required: true },
}, { versionKey: false });

export const Session = mongoose.model('Session', schema);

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function sessionCookies(secure) {
  const name = secure ? '__Host-campusfix' : 'campusfix';
  const options = { httpOnly: true, secure, sameSite: 'strict', path: '/' };

  function readId(req) {
    const pair = (req.get('cookie') || '').split(';').map(item => item.trim())
      .find(item => item.startsWith(`${name}=`));
    const token = pair?.slice(name.length + 1);
    return token && /^[a-f0-9]{64}$/.test(token) ? hashToken(token) : null;
  }

  async function revoke(req) {
    const id = readId(req);
    if (id) await Session.deleteOne({ _id: id });
  }

  return {
    revoke,
    clear(res) {
      res.clearCookie(name, options);
    },
    async issue(req, res, accountId) {
      await revoke(req);
      const token = randomBytes(32).toString('hex');
      const now = Date.now();
      await Session.create({
        _id: hashToken(token),
        accountId,
        expiresAt: new Date(now + idleMs),
        absoluteExpiry: new Date(now + lifetimeMs),
      });
      res.cookie(name, token, { ...options, maxAge: lifetimeMs });
    },
    async read(req, { touch }) {
      const id = readId(req);
      if (!id) return null;
      const now = new Date();
      const filter = { _id: id, expiresAt: { $gt: now }, absoluteExpiry: { $gt: now } };
      const session = await Session.findOne(filter).lean();
      if (!session || !touch) return session;
      const expiresAt = new Date(Math.min(now.getTime() + idleMs, session.absoluteExpiry.getTime()));
      return Session.findOneAndUpdate(filter, { $max: { expiresAt } }, { returnDocument: 'after' }).lean();
    },
  };
}
