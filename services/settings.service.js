import { supabaseAdmin } from '../config/supabase.js';

// ── getSettings ───────────────────────────────────────────────────────────────
// Returns the single settings row.
// Called by the frontend on load (pricing display) and by the Order Engine
// internally (price recalculation). Always returns fresh data — no caching
// so admin pricing updates take effect on the next order immediately.
//
export const getSettings = async () => {
  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('pricing, payment, business, updated_at')
    .eq('id', 1)
    .single();

  if (error) throw error;
  return data;
};

// ── updateSettings ────────────────────────────────────────────────────────────
// Admin only. Partial update — only provided keys are merged.
// Uses JSONB merge so updating settings.payment doesn't wipe settings.pricing.
//
export const updateSettings = async (updates) => {
  const allowed = ['pricing', 'payment', 'business'];
  const payload = {};

  for (const key of allowed) {
    if (updates[key] !== undefined) {
      payload[key] = updates[key];
    }
  }

  if (Object.keys(payload).length === 0) {
    const err = new Error('No valid fields provided. Allowed: pricing, payment, business');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('settings')
    .update(payload)
    .eq('id', 1)
    .select('pricing, payment, business, updated_at')
    .single();

  if (error) throw error;
  return data;
};

// ── calculateOrderPrice ───────────────────────────────────────────────────────
// THE most important function in the backend.
// Recalculates the full order price server-side from the pricing table.
// Called by the Order Engine — never trusts frontend price values.
//
// Parameters (all come from the validated request body):
//   stoneType        — matches top-level key in settings.pricing
//   selectedSize     — size key ("40x60") or variant ("big"/"small")
//   blasting         — "withBlasting" | "withoutBlasting" | null
//   extraNames       — integer count of additional names
//   imageDecalCount  — integer count of image-type decals
//   frameDecalCount  — integer count of frame-type decals
//   rushFeeApplied   — boolean (future feature, defaults false)
//
// Returns: { basePrice, addOnsPrice, totalPrice }
// Throws:  400-coded error if the combination is unavailable (null price)
//
export const calculateOrderPrice = async ({
  stoneType,
  selectedSize,
  blasting        = null,
  extraNames      = 0,
  imageDecalCount = 0,
  frameDecalCount = 0,
  rushFeeApplied  = false,
}) => {
  const { pricing } = await getSettings();

  let basePrice = null;

  // ── Base price lookup ──────────────────────────────────────────────────────
  // Each stone type has a different lookup structure in the pricing JSON.

  switch (stoneType) {

    // Direct size key lookup: pricing.standardGravestone["40x60"]
    case 'standardGravestone':
    case 'blackGalaxyGravestone': {
      if (!selectedSize) {
        const err = new Error(`selectedSize is required for ${stoneType}`);
        err.statusCode = 400;
        throw err;
      }
      const priceMap = pricing[stoneType];
      if (!priceMap || !(selectedSize in priceMap)) {
        const err = new Error(
          `Size "${selectedSize}" is not available for ${stoneType}. ` +
          `Valid sizes: ${Object.keys(priceMap || {}).join(', ')}`
        );
        err.statusCode = 400;
        throw err;
      }
      basePrice = priceMap[selectedSize];
      break;
    }

    // Two-level lookup: pricing.urn["withBlasting"]["big"]
    case 'urn':
    case 'tableSign': {
      if (!blasting || !selectedSize) {
        const err = new Error(`blasting and selectedSize are required for ${stoneType}`);
        err.statusCode = 400;
        throw err;
      }
      const blastingMap = pricing[stoneType]?.[blasting];
      if (!blastingMap) {
        const err = new Error(`Blasting option "${blasting}" is not valid for ${stoneType}`);
        err.statusCode = 400;
        throw err;
      }
      if (!(selectedSize in blastingMap)) {
        const err = new Error(
          `Size "${selectedSize}" is not available for ${stoneType}/${blasting}. ` +
          `Valid: ${Object.keys(blastingMap).join(', ')}`
        );
        err.statusCode = 400;
        throw err;
      }
      basePrice = blastingMap[selectedSize];
      break;
    }

    // Direct size key lookup: pricing.pictureFrame["4.5x6"]
    case 'pictureFrame': {
      if (!selectedSize) {
        const err = new Error('selectedSize is required for pictureFrame');
        err.statusCode = 400;
        throw err;
      }
      const priceMap = pricing.pictureFrame;
      if (!priceMap || !(selectedSize in priceMap)) {
        const err = new Error(
          `Size "${selectedSize}" is not available for pictureFrame. ` +
          `Valid: ${Object.keys(priceMap || {}).join(', ')}`
        );
        err.statusCode = 400;
        throw err;
      }
      basePrice = priceMap[selectedSize];
      break;
    }

    // Direct size-range key lookup: pricing.base["30x40-40x50"]
    case 'base': {
      if (!selectedSize) {
        const err = new Error('selectedSize is required for base');
        err.statusCode = 400;
        throw err;
      }
      const priceMap = pricing.base;
      if (!priceMap || !(selectedSize in priceMap)) {
        const err = new Error(
          `Size range "${selectedSize}" is not available for base. ` +
          `Valid: ${Object.keys(priceMap || {}).join(', ')}`
        );
        err.statusCode = 400;
        throw err;
      }
      basePrice = priceMap[selectedSize];
      break;
    }

    default: {
      const err = new Error(
        `Unknown stoneType "${stoneType}". ` +
        `Valid: standardGravestone, blackGalaxyGravestone, urn, tableSign, pictureFrame, base`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  // ── Null price = unavailable combination ───────────────────────────────────
  // e.g. blackGalaxyGravestone "20x30" = null, tableSign withoutBlasting = null
  // Reject server-side so the frontend can never submit an impossible order.
  if (basePrice === null || basePrice === undefined) {
    const err = new Error(
      `The combination of ${stoneType} / ${selectedSize}` +
      (blasting ? ` / ${blasting}` : '') +
      ` is not currently available`
    );
    err.statusCode = 400;
    throw err;
  }

  // ── Add-ons calculation ────────────────────────────────────────────────────
  const additionalNameFee = (pricing.additionalName || 0) * Math.max(0, extraNames);
  const imageDecalFee     = (pricing.imageDecal     || 0) * Math.max(0, imageDecalCount);
  const frameDecalFee     = (pricing.frameDecal     || 0) * Math.max(0, frameDecalCount);
  const rushFee           = rushFeeApplied ? (pricing.rushFee || 0) : 0;

  const addOnsPrice = additionalNameFee + imageDecalFee + frameDecalFee + rushFee;
  const totalPrice  = basePrice + addOnsPrice;

  return {
    basePrice:   Number(basePrice),
    addOnsPrice: Number(addOnsPrice),
    totalPrice:  Number(totalPrice),

    // Breakdown for transparency/receipts
    breakdown: {
      base:            Number(basePrice),
      additionalNames: Number(additionalNameFee),
      imageDecals:     Number(imageDecalFee),
      frameDecals:     Number(frameDecalFee),
      rushFee:         Number(rushFee),
    },
  };
};