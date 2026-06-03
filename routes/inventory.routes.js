import { Router } from 'express';
import { verifyToken }                 from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import * as InventoryController        from '../controllers/inventory.controller.js';

const router = Router();

// All inventory routes are admin only
const guard = [verifyToken, requireActive, requireAdmin];

router.get(  '/',              ...guard, InventoryController.getInventory);
router.get(  '/low-stock',     ...guard, InventoryController.getLowStock);
router.get(  '/:id',          ...guard, InventoryController.getInventoryItem);
router.post( '/',              ...guard, InventoryController.createInventoryItem);
router.patch('/:id',           ...guard, InventoryController.updateInventoryItem);
router.delete('/:id',          ...guard, InventoryController.deleteInventoryItem);

export default router;