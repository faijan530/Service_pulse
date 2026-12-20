import { Router } from 'express';
import { createUsageController } from '../controllers/usage.controller.js';

export function createUsageRouter(usageService) {
  const router = Router();
  const controller = createUsageController(usageService);
  router.get('/', controller.getDashboard);
  return router;
}
