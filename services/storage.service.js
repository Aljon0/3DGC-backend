import { supabaseAdmin } from '../config/supabase.js';
import { v4 as uuidv4 }  from 'uuid';

const BUCKET_SNAPSHOTS = process.env.BUCKET_SNAPSHOTS || 'order-snapshots';
const BUCKET_RECEIPTS  = process.env.BUCKET_RECEIPTS  || 'payment-receipts';
const BUCKET_ASSETS    = process.env.BUCKET_ASSETS    || 'elements';
const BUCKET_AVATARS   = process.env.BUCKET_AVATARS   || 'avatars';

// ── uploadFile ────────────────────────────────────────────────────────────────
// Internal helper. Uploads a buffer to a Supabase Storage bucket.
//
// isPublic = true  → returns permanent public URL (never expires)
//                    use for assets loaded directly by Three.js / browser
// isPublic = false → returns signed URL (1 year)
//                    use for private order files (receipts, snapshots)
//
const uploadFile = async ({ bucket, folder, fileBuffer, mimetype, isPublic = false }) => {
  const ext      = mimetype.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
  const filename = folder
    ? `${folder}/${uuidv4()}.${ext}`
    : `${uuidv4()}.${ext}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(bucket)
    .upload(filename, fileBuffer, {
      contentType:  mimetype,
      cacheControl: '31536000',  // 1 year cache — assets don't change
      upsert:       false,
    });

  if (uploadError) throw uploadError;

  if (isPublic) {
    // getPublicUrl is synchronous — no network call, just constructs the URL
    // Format: https://[project].supabase.co/storage/v1/object/public/[bucket]/[filename]
    // This URL is permanent and never expires — safe for THREE.TextureLoader
    const { data } = supabaseAdmin.storage
      .from(bucket)
      .getPublicUrl(filename);

    return data.publicUrl;
  }

  // Private bucket — signed URL valid for 1 year
  const { data: signedData, error: signedError } = await supabaseAdmin.storage
    .from(bucket)
    .createSignedUrl(filename, 60 * 60 * 24 * 365);

  if (signedError) throw signedError;
  return signedData.signedUrl;
};

// ── uploadSnapshot ────────────────────────────────────────────────────────────
// 3D canvas PNG captured at checkout.
// Private — only admin and order owner need to view this.
//
export const uploadSnapshot = async ({ fileBuffer, mimetype, orderId }) => {
  return uploadFile({
    bucket:    BUCKET_SNAPSHOTS,
    folder:    `snapshots/${orderId}`,
    fileBuffer,
    mimetype,
    isPublic:  false,
  });
};

// ── uploadReceipt ─────────────────────────────────────────────────────────────
// Customer payment proof image.
// Private — sensitive financial document.
//
export const uploadReceipt = async ({ fileBuffer, mimetype, orderId }) => {
  return uploadFile({
    bucket:    BUCKET_RECEIPTS,
    folder:    `receipts/${orderId}`,
    fileBuffer,
    mimetype,
    isPublic:  false,
  });
};

// ── uploadAsset ───────────────────────────────────────────────────────────────
// Admin design assets: textures, frame decals, image decals.
//
// MUST return a permanent public URL — Three.js TextureLoader loads these
// directly in the browser. A signed/expiring URL would break textures
// after the URL expires.
//
// URL format:
//   https://[project].supabase.co/storage/v1/object/public/elements/[category]/[uuid].jpg
//
export const uploadAsset = async ({ fileBuffer, mimetype, category }) => {
  return uploadFile({
    bucket:    BUCKET_ASSETS,
    folder:    category?.trim() || 'misc',  // e.g. "texture", "frame", "image_decal"
    fileBuffer,
    mimetype,
    isPublic:  true,                        // PERMANENT public URL — never expires
  });
};

// ── uploadTemplateThumbnail ───────────────────────────────────────────────────
// Canvas snapshot when admin saves a design template.
// Public — displayed in the template gallery for all users.
//
export const uploadTemplateThumbnail = async ({ fileBuffer, mimetype, templateId }) => {
  return uploadFile({
    bucket:    BUCKET_ASSETS,
    folder:    `templates`,
    fileBuffer,
    mimetype,
    isPublic:  true,
  });
};

// ── uploadMessageImage ────────────────────────────────────────────────────────
// Image attachments in chat messages.
// Public so the recipient's browser can load it directly in the chat UI.
//
export const uploadMessageImage = async ({ fileBuffer, mimetype, conversationId }) => {
  return uploadFile({
    bucket:    BUCKET_ASSETS,
    folder:    `messages`,
    fileBuffer,
    mimetype,
    isPublic:  true,
  });
};

// ── uploadAvatar ──────────────────────────────────────────────────────────────
// User profile photos.
// Public — displayed throughout the UI.
//
export const uploadAvatar = async ({ fileBuffer, mimetype, userId }) => {
  return uploadFile({
    bucket:    BUCKET_AVATARS,
    folder:    `avatars`,
    fileBuffer,
    mimetype,
    isPublic:  true,
  });
};