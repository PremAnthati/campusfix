import mongoose from 'mongoose';

export function connectDatabase(options = {}) {
  const uri = process.env.MONGODB_URI;
  if (process.env.NODE_ENV === 'production' && !uri) {
    throw new Error('Set MONGODB_URI in production.');
  }
  return mongoose.connect(uri || 'mongodb://127.0.0.1:27017/campusfix', {
    serverSelectionTimeoutMS: 5000,
    ...options,
  });
}
