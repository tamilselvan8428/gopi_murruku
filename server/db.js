import mongoose from 'mongoose';

const DEFAULT_URI = 'mongodb://127.0.0.1:27017/gopi_muruku_billing';

export async function connectDB() {
  const uri = process.env.MONGODB_URI || DEFAULT_URI;
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  await mongoose.connect(uri);
  console.log(`[MongoDB] Connected to ${uri}`);
  return mongoose.connection;
}
