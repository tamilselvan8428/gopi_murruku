import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { connectDB } from './db.js';
import productsRouter from './routes/products.js';
import billsRouter from './routes/bills.js';
import staffRouter from './routes/staff.js';
import customersRouter from './routes/customers.js';
import settingsRouter, { getOrCreateSettings } from './routes/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function startServer(port = process.env.PORT || 5000) {
  await connectDB();
  await getOrCreateSettings();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, db: 'mongodb', timestamp: new Date().toISOString() });
  });

  app.use('/api/products', productsRouter);
  app.use('/api/bills', billsRouter);
  app.use('/api/staff', staffRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/settings', settingsRouter);

  // Serve built Vite frontend if dist exists (for production web or Electron later)
  const distDir = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return new Promise((resolve) => {
    const server = app.listen(port, '127.0.0.1', () => {
      console.log(`[Server] Gopi Murukku API running at http://127.0.0.1:${port}`);
      resolve(server);
    });
  });
}

// Start automatically when run directly
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  startServer().catch((err) => {
    console.error('[Server] Failed to start:', err);
    process.exit(1);
  });
}
