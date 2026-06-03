import { Router } from 'express';
import { verifyToken }   from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import * as UserController from '../controllers/user.controller.js';

const router = Router();

// ── Customer routes ───────────────────────────────────────────────────────
router.post('/sync', verifyToken, requireActive, UserController.syncUser);
router.get('/me',    verifyToken, requireActive, UserController.getMe);
router.patch('/me',  verifyToken, requireActive, UserController.updateMe);

// ── Admin routes ──────────────────────────────────────────────────────────
// These are mounted at /api/admin in app.js
// So router path /users → full path /api/admin/users
router.get(  '/users',         verifyToken, requireActive, requireAdmin, UserController.getAllUsers);
router.patch('/users/:id/ban', verifyToken, requireActive, requireAdmin, UserController.setUserStatus);

export default router;