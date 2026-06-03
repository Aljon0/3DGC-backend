import * as SettingsService from '../services/settings.service.js';

// ── GET /api/settings ─────────────────────────────────────────────────────────
// Public to all authenticated users.
// Frontend uses this to populate the pricing display and the
// admin SystemSettingsPage form.
//
export const getSettings = async (req, res, next) => {
  try {
    const settings = await SettingsService.getSettings();
    res.status(200).json({ settings });
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/settings ───────────────────────────────────────────────────────
// Admin only. Accepts partial updates to pricing, payment, or business JSON.
//
// Example body (update payment QR code only):
// { "payment": { "qr_code_url": "https://...", "gcash_number": "09..." } }
//
// Example body (update a single pricing value):
// { "pricing": { ...fullPricingObject, "additionalName": 600 } }
//
// Note: the entire pricing/payment/business object must be sent — these
// are JSON columns, not individual columns. The frontend settings form
// should load current values first, merge the change, then submit the full object.
//
export const updateSettings = async (req, res, next) => {
  try {
    const { pricing, payment, business } = req.body;

    if (!pricing && !payment && !business) {
      return res.status(400).json({
        error: 'Provide at least one field to update: pricing, payment, or business',
      });
    }

    const updated = await SettingsService.updateSettings({ pricing, payment, business });
    res.status(200).json({ settings: updated });
  } catch (err) {
    next(err);
  }
};

// ── POST /api/settings/validate-price ─────────────────────────────────────────
// Optional utility endpoint. Lets the frontend verify a price before checkout.
// Returns the server-computed price breakdown for a given configuration.
// Useful for showing the user the final price before they confirm the order.
//
export const validatePrice = async (req, res, next) => {
  try {
    const {
      stoneType,
      selectedSize,
      blasting,
      extraNames,
      imageDecalCount,
      frameDecalCount,
      rushFeeApplied,
    } = req.body;

    if (!stoneType) {
      return res.status(400).json({ error: 'stoneType is required' });
    }

    const price = await SettingsService.calculateOrderPrice({
      stoneType,
      selectedSize,
      blasting,
      extraNames:      parseInt(extraNames)      || 0,
      imageDecalCount: parseInt(imageDecalCount) || 0,
      frameDecalCount: parseInt(frameDecalCount) || 0,
      rushFeeApplied:  Boolean(rushFeeApplied),
    });

    res.status(200).json({ price });
  } catch (err) {
    next(err);
  }
};