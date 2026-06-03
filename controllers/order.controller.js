import * as OrderService from '../services/order.service.js';

// ── POST /api/orders/checkout ─────────────────────────────────────────────────
// Expects multipart/form-data with:
//   - snapshot  (file)    — PNG from R3F canvas
//   - orderData (JSON string in form field) — full customizer state
//
export const checkout = async (req, res, next) => {
  try {
    // orderData arrives as a JSON string inside the multipart form
    let orderData;
    try {
      orderData = JSON.parse(req.body.orderData);
    } catch {
      return res.status(400).json({ error: 'orderData must be a valid JSON string' });
    }

    const order = await OrderService.createCheckoutOrder({
      customerId:      req.user.id,
      customerName:    req.user.name,
      orderData,
      snapshotBuffer:  req.file?.buffer   || null,
      snapshotMimetype: req.file?.mimetype || null,
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/orders/walk-in ──────────────────────────────────────────────────
// Admin only. JSON body — no file upload needed.
//
export const createWalkIn = async (req, res, next) => {
  try {
    const order = await OrderService.createWalkInOrder({
      adminId:   req.user.id,
      orderData: req.body,
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/orders ───────────────────────────────────────────────────────────
// Admin: all orders. Customer: own orders only.
// Query params: status, isWalkIn, page, limit
//
export const getOrders = async (req, res, next) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page)  || 1);
    const limit   = Math.min(100, parseInt(req.query.limit) || 20);
    const status  = req.query.status   || undefined;
    const isWalkIn = req.query.isWalkIn !== undefined
      ? req.query.isWalkIn === 'true'
      : undefined;

    const result = await OrderService.getOrders({
      requesterId:   req.user.id,
      requesterRole: req.user.role,
      status,
      isWalkIn,
      page,
      limit,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

// ── GET /api/orders/:id ───────────────────────────────────────────────────────
export const getOrderById = async (req, res, next) => {
  try {
    const order = await OrderService.getOrderById({
      orderId:       req.params.id,
      requesterId:   req.user.id,
      requesterRole: req.user.role,
    });

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/orders/:id/status ──────────────────────────────────────────────
// Admin only. Drives the order state machine.
// Body: { status, rejectionReason?, notes? }
//
export const updateStatus = async (req, res, next) => {
  try {
    const { status, rejectionReason, notes } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'status is required' });
    }

    const order = await OrderService.updateOrderStatus({
      orderId:         req.params.id,
      newStatus:       status,
      actorRole:       req.user.role,
      actorId:         req.user.id,
      rejectionReason: rejectionReason || '',
      notes:           notes           || '',
    });

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/orders/:id/receipt ──────────────────────────────────────────────
// Customer uploads payment proof. Expects multipart/form-data.
// Field name: "receipt"
//
export const uploadReceipt = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Receipt image file is required' });
    }

    const order = await OrderService.uploadPaymentReceipt({
      orderId:    req.params.id,
      customerId: req.user.id,
      fileBuffer: req.file.buffer,
      mimetype:   req.file.mimetype,
    });

    res.status(200).json({ order });
  } catch (err) {
    next(err);
  }
};