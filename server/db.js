import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;

  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
    return;
  }

  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const FALLBACK_LOCAL_URI = 'mongodb://127.0.0.1:27017/nandhini_snacks_billing';

export async function connectDB() {
  loadEnv();
  const uri = process.env.MONGODB_URI || FALLBACK_LOCAL_URI;
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  await mongoose.connect(uri);
  const label = uri.startsWith('mongodb+srv://') ? 'MongoDB Atlas (.env)' : uri;
  console.log(`[MongoDB] Connected to ${label}`);
  return mongoose.connection;
}
