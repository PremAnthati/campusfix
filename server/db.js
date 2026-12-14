import mongoose from 'mongoose';

export function connectDatabase(options = {}) {
  return mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/campusfix', {
    serverSelectionTimeoutMS: 5000,
    ...options,
  });
}
