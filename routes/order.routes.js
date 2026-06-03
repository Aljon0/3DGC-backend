import { Router } from 'express';
import * as OrderController from '../controllers/order.controller.js';
import { verifyToken } from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import { uploadReceipt, uploadSnapshot } from '../middleware/upload.middleware.js';

const router = Router();

// Customer places order — multipart/form-data (snapshot file + orderData JSON)
router.post(
  '/checkout',
  verifyToken,
  requireActive,
  uploadSnapshot,                   // Processes req.file before controller runs
  OrderController.checkout
);

// Admin creates walk-in order — plain JSON body
router.post(
  '/walk-in',
  verifyToken,
  requireActive,
  requireAdmin,
  OrderController.createWalkIn
);

// List orders (admin: all | customer: own)
router.get(
  '/',
  verifyToken,
  requireActive,
  OrderController.getOrders
);

// Single order detail
router.get(
  '/:id',
  verifyToken,
  requireActive,
  OrderController.getOrderById
);

// Admin updates order status
router.patch('/:id/status', verifyToken, requireActive, OrderController.updateStatus);

// Customer uploads payment receipt — multipart/form-data
router.post(
  '/:id/receipt',
  verifyToken,
  requireActive,
  uploadReceipt,
  OrderController.uploadReceipt
);

export default router;