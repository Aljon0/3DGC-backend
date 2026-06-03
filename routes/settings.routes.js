import { Router } from 'express';
import { verifyToken }                 from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import * as SettingsController         from '../controllers/settings.controller.js';

const router = Router();

// Get full settings (pricing + payment + business)
// Available to all authenticated users — frontend needs pricing for display
router.get(
  '/',
  verifyToken,
  requireActive,
  SettingsController.getSettings
);

// Update settings — admin only
router.patch(
  '/',
  verifyToken,
  requireActive,
  requireAdmin,
  SettingsController.updateSettings
);

// Validate and preview price for a configuration — all authenticated users
router.post(
  '/validate-price',
  verifyToken,
  requireActive,
  SettingsController.validatePrice
);

export default router;