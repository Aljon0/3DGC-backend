import * as InventoryService from '../services/inventory.service.js';

export const getInventory = async (req, res, next) => {
  try {
    const page     = Math.max(1, parseInt(req.query.page)  || 1);
    const limit    = Math.min(100, parseInt(req.query.limit) || 50);
    const category = req.query.category || undefined;

    const result = await InventoryService.getInventory({ category, page, limit });
    res.status(200).json(result);
  } catch (err) { next(err); }
};

export const getLowStock = async (req, res, next) => {
  try {
    const items = await InventoryService.getLowStockItems();
    res.status(200).json({ items });
  } catch (err) { next(err); }
};

export const getInventoryItem = async (req, res, next) => {
  try {
    const item = await InventoryService.getInventoryItem(req.params.id);
    res.status(200).json({ item });
  } catch (err) { next(err); }
};

export const createInventoryItem = async (req, res, next) => {
  try {
    const { name, category, unit, quantity, lowStockThreshold, unitCost } = req.body;
    const item = await InventoryService.createInventoryItem({
      name, category, unit, quantity, lowStockThreshold, unitCost,
    });
    res.status(201).json({ item });
  } catch (err) { next(err); }
};

export const updateInventoryItem = async (req, res, next) => {
  try {
    const item = await InventoryService.updateInventoryItem(req.params.id, req.body);
    res.status(200).json({ item });
  } catch (err) { next(err); }
};

export const deleteInventoryItem = async (req, res, next) => {
  try {
    await InventoryService.deleteInventoryItem(req.params.id);
    res.status(200).json({ success: true });
  } catch (err) { next(err); }
};