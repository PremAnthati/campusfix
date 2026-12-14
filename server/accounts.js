import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import mongoose from 'mongoose';

export const roles = ['staff', 'admin'];
const schema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: roles },
}, { versionKey: false });

export const Account = mongoose.model('Account', schema);

const derive = promisify(scrypt);
const parameters = { N: 2 ** 16, r: 8, p: 2, maxmem: 96 * 1024 * 1024 };
const dummyHash = `${randomBytes(16).toString('hex')}:${randomBytes(64).toString('hex')}`;

export function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

export function validPassword(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64, parameters);
  return `${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(password, hash = dummyHash) {
  const [salt, encoded] = hash.split(':');
  const key = await derive(password, salt, 64, parameters);
  return timingSafeEqual(key, Buffer.from(encoded, 'hex'));
}
