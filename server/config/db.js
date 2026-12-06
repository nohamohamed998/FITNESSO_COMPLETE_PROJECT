import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  // Validate the target before giving it to the driver or performing any network lookup.
  if (!/^mongodb:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/[a-zA-Z0-9_-]+$/.test(uri || '')) {
    throw new Error('Set MONGODB_URI to a local MongoDB database, e.g. mongodb://127.0.0.1:27017/fitnesso_restored.');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoCreate: false, autoIndex: false });
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}
