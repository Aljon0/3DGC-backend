import { supabaseAdmin } from '../config/supabase.js';

// ── getInventory ──────────────────────────────────────────────────────────────
// Returns all inventory items with optional category filter.
// Low-stock flag is computed per row so the frontend can highlight alerts.
//
export const getInventory = async ({ category, page = 1, limit = 50 } = {}) => {
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
    .from('inventory')
    .select('*', { count: 'exact' })
    .order('category', { ascending: true })
    .order('name',     { ascending: true })
    .range(offset, offset + limit - 1);

  if (category?.trim()) {
    query = query.eq('category', category.trim());
  }

  const { data, error, count } = await query;
  if (error) throw error;

  // Attach computed low_stock boolean so frontend doesn't need to recalculate
  const items = data.map(item => ({
    ...item,
    is_low_stock: item.quantity <= item.low_stock_threshold,
  }));

  return { items, total: count, page, totalPages: Math.ceil(count / limit) };
};

// ── getLowStockItems ──────────────────────────────────────────────────────────
// Returns only items at or below threshold.
// Used by admin dashboard alert badge.
//
export const getLowStockItems = async () => {
  const { data, error } = await supabaseAdmin
    .from('low_stock_items')   // Uses the view defined in schema
    .select('*');

  if (error) throw error;
  return data;
};

// ── getInventoryItem ──────────────────────────────────────────────────────────
export const getInventoryItem = async (id) => {
  const { data, error } = await supabaseAdmin
    .from('inventory')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !data) {
    const err = new Error('Inventory item not found');
    err.statusCode = 404;
    throw err;
  }

  return { ...data, is_low_stock: data.quantity <= data.low_stock_threshold };
};

// ── createInventoryItem ───────────────────────────────────────────────────────
export const createInventoryItem = async ({
  name,
  category,
  unit,
  quantity        = 0,
  lowStockThreshold = 0,
  unitCost        = 0,
}) => {
  if (!name?.trim() || !category?.trim() || !unit?.trim()) {
    const err = new Error('name, category, and unit are required');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('inventory')
    .insert({
      name:                name.trim(),
      category:            category.trim(),
      unit:                unit.trim(),
      quantity:            Math.max(0, Number(quantity)),
      low_stock_threshold: Math.max(0, Number(lowStockThreshold)),
      unit_cost:           Math.max(0, Number(unitCost)),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

// ── updateInventoryItem ───────────────────────────────────────────────────────
// Partial update — only provided fields are changed.
// Supports both absolute set and relative adjustment for quantity.
//
//   adjustQuantity: +N or -N — adds/subtracts from current quantity
//   quantity:       absolute value — sets quantity directly
//
// Only one of adjustQuantity or quantity should be provided per call.
//
export const updateInventoryItem = async (id, updates) => {
  const {
    name,
    category,
    unit,
    quantity,
    adjustQuantity,
    lowStockThreshold,
    unitCost,
  } = updates;

  // Verify item exists first
  const existing = await getInventoryItem(id);

  const payload = {};
  if (name?.trim())     payload.name     = name.trim();
  if (category?.trim()) payload.category = category.trim();
  if (unit?.trim())     payload.unit     = unit.trim();

  if (unitCost         !== undefined) payload.unit_cost           = Math.max(0, Number(unitCost));
  if (lowStockThreshold !== undefined) payload.low_stock_threshold = Math.max(0, Number(lowStockThreshold));

  // Quantity: absolute set takes precedence over relative adjustment
  if (quantity !== undefined) {
    payload.quantity = Math.max(0, Number(quantity));
  } else if (adjustQuantity !== undefined) {
    const newQty = Number(existing.quantity) + Number(adjustQuantity);
    payload.quantity = Math.max(0, newQty);   // Floor at 0 — stock can't go negative
  }

  if (Object.keys(payload).length === 0) {
    const err = new Error('No valid fields provided for update');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('inventory')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return { ...data, is_low_stock: data.quantity <= data.low_stock_threshold };
};

// ── deleteInventoryItem ───────────────────────────────────────────────────────
export const deleteInventoryItem = async (id) => {
  const { error } = await supabaseAdmin
    .from('inventory')
    .delete()
    .eq('id', id);

  if (error) throw error;
  return { success: true };
};