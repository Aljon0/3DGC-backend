import multer from 'multer';

// Store files in memory as Buffer — we pass them directly to Supabase Storage.
// Never write to disk on the server. This keeps the backend stateless.
const memoryStorage = multer.memoryStorage();

// ── File type validators ──────────────────────────────────────────────────────

const imageFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Only JPEG, PNG, and WebP images are allowed');
    err.code  = 'INVALID_FILE_TYPE';
    cb(err, false);
  }
};

// ── uploadReceipt ─────────────────────────────────────────────────────────────
// For POST /api/orders/:id/receipt
// Accepts: JPEG, PNG, WebP — max 5MB
// Field name: "receipt"
//
export const uploadReceipt = multer({
  storage:  memoryStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 },  // 5MB
}).single('receipt');

// ── uploadSnapshot ────────────────────────────────────────────────────────────
// For POST /api/orders/checkout
// The R3F canvas produces a PNG blob — we receive it as a file, not base64,
// to keep the JSON payload small and avoid base64 overhead.
// Field name: "snapshot"
//
export const uploadSnapshot = multer({
  storage:  memoryStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 8 * 1024 * 1024 },  // 8MB — R3F snapshots can be large
}).single('snapshot');

// ── uploadAsset ───────────────────────────────────────────────────────────────
// For POST /api/designs/elements and POST /api/designs/templates/thumbnail
// Admin-only. Accepts images.
// Field name: "asset"
//
export const uploadAsset = multer({
  storage:  memoryStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 10 * 1024 * 1024 },  // 10MB — textures can be high-res
}).single('asset');

// ── uploadMessage ─────────────────────────────────────────────────────────────
// For POST /api/chat/send (image attachments in chat)
// Field name: "image"
//
export const uploadMessage = multer({
  storage:  memoryStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
}).single('image');