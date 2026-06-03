import { Router } from 'express';
import { verifyToken }                 from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import { uploadAsset }                 from '../middleware/upload.middleware.js';
import * as DesignController           from '../controllers/design.controller.js';

const router = Router();

const auth      = [verifyToken, requireActive];
const adminOnly = [verifyToken, requireActive, requireAdmin];

// ── Elements ──────────────────────────────────────────────────────────────────

// All authenticated users can read elements (customizer needs them)
router.get(   '/elements',     ...auth,      DesignController.getElements);

// Admin only: create and delete
router.post(  '/elements',     ...adminOnly, uploadAsset, DesignController.createElement);
router.delete('/elements/:id', ...adminOnly, DesignController.deleteElement);

// ── Templates ─────────────────────────────────────────────────────────────────

// All authenticated users can read published templates
router.get(   '/templates',     ...auth,      DesignController.getTemplates);
router.get(   '/templates/:id', ...auth,      DesignController.getTemplateById);

// Admin only: create, update, delete
router.post(  '/templates',     ...adminOnly, uploadAsset, DesignController.createTemplate);
router.patch( '/templates/:id', ...adminOnly, uploadAsset, DesignController.updateTemplate);
router.delete('/templates/:id', ...adminOnly, DesignController.deleteTemplate);

export default router;