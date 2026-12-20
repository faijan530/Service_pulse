import express from 'express';
import { fileURLToPath } from 'node:url';
import { readUsage } from './repositories/usage.repository.js';
import { createUsageService } from './services/usage.service.js';
import { createUsageRouter } from './routes/usage.routes.js';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp(source = readUsage()) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api/usage', createUsageRouter(createUsageService(source)));
  app.use('/api', (_req, res) => res.status(404).json({ message: 'API route not found.' }));
  app.use(express.static(clientDist));

  app.use((error, _req, res, _next) => {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    console.error(error);
    return res.status(500).json({ message: 'Unable to load service usage.' });
  });

  return app;
}
