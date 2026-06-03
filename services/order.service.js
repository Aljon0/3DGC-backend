import { supabaseAdmin } from '../config/supabase.js';
import { calculateOrderPrice } from './settings.service.js';
import { uploadReceipt, uploadSnapshot } from './storage.service.js';

// ── Status transition rules ───────────────────────────────────────────────────
// Defines which status changes are legal and who can make them.
// Any transition not in this map is rejected with 400.
//
const ALLOWED_TRANSITIONS = {
  new: {
    awaiting_payment: 'admin',   // ← Admin accepts → customer must pay
    cancelled:        'both',
  },
  awaiting_payment: {
    processing: 'admin',         // ← Admin confirms receipt
    cancelled:  'both',
  },
  awaiting_2nd_payment: {
    processing: 'admin',
    cancelled:  'both',
  },
  processing: {
    finished:             'admin',
    awaiting_2nd_payment: 'admin',
    cancelled:            'both',
  },
  finished:  {},
  cancelled: {},
};

// ── createCheckoutOrder ───────────────────────────────────────────────────────
// Handles POST /api/orders/checkout
// Called when a customer places an order from the 3D customizer.
//
// Steps:
//   1. Recalculate price server-side (never trust frontend)
//   2. Upload snapshot to Supabase Storage
//   3. Insert order row
//   4. amount_paid starts at 0 — only updated when admin confirms payment receipt
//
export const createCheckoutOrder = async ({
  customerId,
  customerName,
  orderData,
  snapshotBuffer,
  snapshotMimetype,
}) => {
  const {
    stoneType,
    texture,
    dimensions,
    decals          = [],
    gravestoneType,
    blasting,
    selectedSize,
    extraNames      = 0,
    imageDecalCount = 0,
    frameDecalCount = 0,
    rushFeeApplied  = false,
    paymentType,
    notes,
  } = orderData;

  // 1. Server-side price calculation
  const { basePrice, addOnsPrice, totalPrice } =
    await calculateOrderPrice({
      stoneType,
      selectedSize,
      blasting,
      extraNames:      parseInt(extraNames)      || 0,
      imageDecalCount: parseInt(imageDecalCount) || 0,
      frameDecalCount: parseInt(frameDecalCount) || 0,
      rushFeeApplied:  Boolean(rushFeeApplied),
    });

  // 2. Payment type validation
  if (!['full', 'partial'].includes(paymentType)) {
    const err = new Error('paymentType must be full or partial');
    err.statusCode = 400;
    throw err;
  }

  // 3. Generate order id early — needed for snapshot folder path
  const { v4: uuidv4 } = await import('uuid');
  const orderId = uuidv4();

  // 4. Upload snapshot if provided
  let snapshotUrl = null;
  if (snapshotBuffer && snapshotMimetype) {
    snapshotUrl = await uploadSnapshot({
      fileBuffer: snapshotBuffer,
      mimetype:   snapshotMimetype,
      orderId,
    });
  }

  // 5. Insert order
  // amount_paid starts at 0 — payment hasn't been confirmed yet.
  // balance starts at totalPrice — full amount is outstanding.
  // updateOrderStatus() will set the correct amount_paid when admin
  // confirms the receipt (awaiting_payment → processing).
  const { data: order, error } = await supabaseAdmin
    .from('orders')
    .insert({
      id:                orderId,
      customer_id:       customerId,
      customer_name:     customerName,
      stone_type:        stoneType,
      texture:           texture    || null,
      dimensions:        dimensions || null,
      decals:            decals,
      gravestone_type:   gravestoneType || null,
      blasting:          blasting       || null,
      selected_size:     selectedSize,
      extra_names:       parseInt(extraNames)      || 0,
      image_decal_count: parseInt(imageDecalCount) || 0,
      frame_decal_count: parseInt(frameDecalCount) || 0,
      rush_fee_applied:  Boolean(rushFeeApplied),
      base_price:        basePrice,
      add_ons_price:     addOnsPrice,
      total_price:       totalPrice,
      payment_type:      paymentType,
      amount_paid:       0,            // ← 0 until admin confirms payment
      balance:           totalPrice,   // ← full amount outstanding at creation
      status:            'new',
      is_walk_in:        false,
      snapshot_url:      snapshotUrl,
      notes:             notes || null,
    })
    .select()
    .single();

  if (error) throw error;
  return order;
};

// ── createWalkInOrder ─────────────────────────────────────────────────────────
// Handles POST /api/orders/walk-in
// Admin creates order directly for in-person customers.
// No snapshot, no payment proof — paid in full, in person.
// Starts directly at 'processing' — skips new / awaiting_payment / awaiting_2nd_payment.
//
export const createWalkInOrder = async ({ adminId, orderData }) => {
  const {
    customerName,
    stoneType,
    texture,
    dimensions,
    decals          = [],
    gravestoneType,
    blasting,
    selectedSize,
    extraNames      = 0,
    imageDecalCount = 0,
    frameDecalCount = 0,
    rushFeeApplied  = false,
    notes,
  } = orderData;

  if (!customerName?.trim()) {
    const err = new Error('customerName is required for walk-in orders');
    err.statusCode = 400;
    throw err;
  }

  // Server-side price recalculation — walk-ins use the same pricing engine
  const { basePrice, addOnsPrice, totalPrice } =
    await calculateOrderPrice({
      stoneType,
      selectedSize,
      blasting,
      extraNames:      parseInt(extraNames)      || 0,
      imageDecalCount: parseInt(imageDecalCount) || 0,
      frameDecalCount: parseInt(frameDecalCount) || 0,
      rushFeeApplied:  Boolean(rushFeeApplied),
    });

  // Walk-ins:
  //   - payment_type = 'full'  (always paid in person upfront)
  //   - amount_paid  = totalPrice
  //   - balance      = 0
  //   - status       = 'processing'  (skip new → awaiting_payment → 2nd_payment)
  const { data: order, error } = await supabaseAdmin
    .from('orders')
    .insert({
      customer_id:       adminId,
      customer_name:     customerName.trim(),
      stone_type:        stoneType,
      texture:           texture    || null,
      dimensions:        dimensions || null,
      decals:            decals,
      gravestone_type:   gravestoneType || null,
      blasting:          blasting       || null,
      selected_size:     selectedSize,
      extra_names:       parseInt(extraNames)      || 0,
      image_decal_count: parseInt(imageDecalCount) || 0,
      frame_decal_count: parseInt(frameDecalCount) || 0,
      rush_fee_applied:  Boolean(rushFeeApplied),
      base_price:        basePrice,
      add_ons_price:     addOnsPrice,
      total_price:       totalPrice,
      payment_type:      'full',       // Always full for walk-ins
      amount_paid:       totalPrice,   // Paid in full in person
      balance:           0,
      status:            'processing', // Skip all payment-pending stages
      is_walk_in:        true,
      snapshot_url:      null,         // No online customizer used
      notes:             notes || null,
    })
    .select()
    .single();

  if (error) throw error;
  return order;
};

// ── uploadPaymentReceipt ──────────────────────────────────────────────────────
// Handles POST /api/orders/:id/receipt
// Customer uploads proof of payment.
// Only valid when order status is 'new' or 'awaiting_2nd_payment'.
//
export const uploadPaymentReceipt = async ({
  orderId,
  customerId,
  fileBuffer,
  mimetype,
}) => {
  // Fetch order and verify ownership + status
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, customer_id, status, is_walk_in')
    .eq('id', orderId)
    .single();

  if (fetchError || !order) {
    const err = new Error('Order not found');
    err.statusCode = 404;
    throw err;
  }

  // Only the order owner can upload a receipt
  if (order.customer_id !== customerId) {
    const err = new Error('You do not have permission to update this order');
    err.statusCode = 403;
    throw err;
  }

  // Walk-in orders don't need digital receipts
  if (order.is_walk_in) {
    const err = new Error('Walk-in orders do not require payment proof upload');
    err.statusCode = 400;
    throw err;
  }

  // Only accept receipt uploads at the correct stages
  const acceptableStatuses = ['awaiting_payment', 'awaiting_2nd_payment'];

  if (!acceptableStatuses.includes(order.status)) {
    const err = new Error(
      `Cannot upload receipt for an order with status "${order.status}". ` +
      `Receipt upload is only allowed when status is: ${acceptableStatuses.join(', ')}`
    );
    err.statusCode = 400;
    throw err;
  }

  // Upload to Supabase Storage
  const receiptUrl = await uploadReceipt({ fileBuffer, mimetype, orderId });

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('orders')
    .update({ payment_proof_url: receiptUrl })
    .eq('id', orderId)
    .select()
    .single();

  if (updateError) throw updateError;
  return updated;
};

// ── updateOrderStatus ─────────────────────────────────────────────────────────
// Handles PATCH /api/orders/:id/status
// Admin-controlled state machine. Validates transitions before applying.
//
export const updateOrderStatus = async ({
  orderId,
  newStatus,
  actorRole,
  actorId,
  rejectionReason,
  notes,
}) => {
  // Fetch current order state — includes customer_id for ownership check
  const { data: order, error: fetchError } = await supabaseAdmin
    .from('orders')
    .select('id, status, payment_type, total_price, amount_paid, balance, is_walk_in, customer_id')
    .eq('id', orderId)
    .single();

  if (fetchError || !order) {
    const err = new Error('Order not found');
    err.statusCode = 404;
    throw err;
  }

  // Customer ownership check
  if (actorRole === 'customer' && order.customer_id !== actorId) {
    const err = new Error('You do not have permission to modify this order');
    err.statusCode = 403;
    throw err;
  }

  const currentStatus = order.status;
  const transitions   = ALLOWED_TRANSITIONS[currentStatus] || {};

  // Validate the transition exists
  if (!(newStatus in transitions)) {
    const err = new Error(
      `Cannot transition order from "${currentStatus}" to "${newStatus}". ` +
      `Allowed next statuses: ${Object.keys(transitions).join(', ') || 'none'}`
    );
    err.statusCode = 400;
    throw err;
  }

  // Validate the actor has permission for this transition
  const requiredRole = transitions[newStatus];
  if (requiredRole !== 'both' && requiredRole !== actorRole) {
    const err = new Error(`Only ${requiredRole} can perform this status transition`);
    err.statusCode = 403;
    throw err;
  }

  // Cancellation requires a reason
  if (newStatus === 'cancelled' && !rejectionReason?.trim()) {
    const err = new Error('rejectionReason is required when cancelling an order');
    err.statusCode = 400;
    throw err;
  }

  // Build update payload
  const updatePayload = { status: newStatus };

  if (newStatus === 'cancelled') {
    updatePayload.rejection_reason = rejectionReason.trim();
  }

  if (notes?.trim()) {
    updatePayload.notes = notes.trim();
  }

  // ── Payment amount updates ─────────────────────────────────────────────────
  const totalPrice = Number(order.total_price);
  const halfPrice  = Number((totalPrice * 0.5).toFixed(2));

  // Admin confirms awaiting_payment → processing
  // Update amount_paid based on payment type
  if (currentStatus === 'awaiting_payment' && newStatus === 'processing') {
    if (order.payment_type === 'full') {
      // Full payment confirmed — mark fully paid
      updatePayload.amount_paid = totalPrice;
      updatePayload.balance     = 0;
    } else {
      // Partial payment — first half confirmed
      updatePayload.amount_paid = halfPrice;
      updatePayload.balance     = Number((totalPrice - halfPrice).toFixed(2));
    }
  }

  // Admin confirms 2nd payment → processing — mark fully paid
  if (currentStatus === 'awaiting_2nd_payment' && newStatus === 'processing') {
    updatePayload.amount_paid = totalPrice;
    updatePayload.balance     = 0;
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('orders')
    .update(updatePayload)
    .eq('id', orderId)
    .select()
    .single();

  if (updateError) throw updateError;
  return updated;
};

// ── getOrders ─────────────────────────────────────────────────────────────────
// Handles GET /api/orders
// Admin: all orders with optional status filter
// Customer: only their own orders
//
export const getOrders = async ({
  requesterId,
  requesterRole,
  status,
  isWalkIn,
  page  = 1,
  limit = 20,
}) => {
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
    .from('orders')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  // Customers only see their own orders
  if (requesterRole === 'customer') {
    query = query.eq('customer_id', requesterId);
  }

  if (status)                 query = query.eq('status', status);
  if (isWalkIn !== undefined) query = query.eq('is_walk_in', isWalkIn);

  const { data, error, count } = await query;
  if (error) throw error;

  return {
    orders: data,
    total:  count,
    page,
    totalPages: Math.ceil(count / limit),
  };
};

// ── getOrderById ──────────────────────────────────────────────────────────────
// Single order fetch with ownership enforcement for customers.
//
export const getOrderById = async ({ orderId, requesterId, requesterRole }) => {
  const { data: order, error } = await supabaseAdmin
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .single();

  if (error || !order) {
    const err = new Error('Order not found');
    err.statusCode = 404;
    throw err;
  }

  // Customers can only view their own orders
  if (requesterRole === 'customer' && order.customer_id !== requesterId) {
    const err = new Error('Order not found');   // Intentionally vague for security
    err.statusCode = 404;
    throw err;
  }

  return order;
};