import { supabaseAdmin }                                   from '../config/supabase.js';
import { uploadAsset, uploadTemplateThumbnail }            from './storage.service.js';

// ─────────────────────────────────────────────────────────────────────────────
// DESIGN ELEMENTS
// Textures, frame decals, image decals — the raw assets for the 3D customizer
// ─────────────────────────────────────────────────────────────────────────────

// ── getElements ───────────────────────────────────────────────────────────────
// Returns all design elements with optional category filter.
// Public to all authenticated users — customizer needs to load these.
//
export const getElements = async ({ category, stoneType } = {}) => {
  let query = supabaseAdmin
    .from('design_elements')
    .select('*')
    .order('category', { ascending: true })
    .order('name',     { ascending: true });

  if (category?.trim()) {
    query = query.eq('category', category.trim());
  }

  if (stoneType?.trim()) {
    // Show textures that match this stone type OR universal textures (stone_type IS NULL)
    query = query.or(`stone_type.eq.${stoneType.trim()},stone_type.is.null`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
};
// ── createElement ─────────────────────────────────────────────────────────────
// Admin uploads a new design element (texture, frame, image decal).
// File is uploaded to Supabase Storage first, then URL is stored in DB.
//
export const createElement = async ({ name, category, stoneType = null, fileBuffer, mimetype }) => {
  if (!name?.trim() || !category?.trim()) {
    const err = new Error('name and category are required');
    err.statusCode = 400;
    throw err;
  }
  if (!fileBuffer) {
    const err = new Error('File is required');
    err.statusCode = 400;
    throw err;
  }

  const url = await uploadAsset({ fileBuffer, mimetype, category: category.trim() });

  const { data, error } = await supabaseAdmin
    .from('design_elements')
    .insert({
      name:       name.trim(),
      category:   category.trim(),
      stone_type: stoneType || null,    // ← add this
      url,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

// ── deleteElement ─────────────────────────────────────────────────────────────
// Admin removes a design element.
// Note: does not delete the file from Storage — URLs may still be
// referenced in existing order decal arrays. Storage cleanup is manual.
//
export const deleteElement = async (id) => {
  const { error } = await supabaseAdmin
    .from('design_elements')
    .delete()
    .eq('id', id);

  if (error) throw error;
  return { success: true };
};

// ─────────────────────────────────────────────────────────────────────────────
// DESIGN TEMPLATES
// Admin-saved 3D canvas states. JSON only — no binary 3D files.
// ─────────────────────────────────────────────────────────────────────────────

// ── getTemplates ──────────────────────────────────────────────────────────────
// Admin: all templates (drafts + published).
// Customers: published only (enforced by RLS + this filter).
//
export const getTemplates = async ({ isAdmin = false, stoneType } = {}) => {
  let query = supabaseAdmin
    .from('design_templates')
    .select('*')
    .order('created_at', { ascending: false });

  if (!isAdmin) {
    query = query.eq('is_published', true);
  }

  if (stoneType?.trim()) {
    query = query.eq('stone_type', stoneType.trim());
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
};

// ── getTemplateById ───────────────────────────────────────────────────────────
export const getTemplateById = async (id, isAdmin = false) => {
  let query = supabaseAdmin
    .from('design_templates')
    .select('*')
    .eq('id', id);

  if (!isAdmin) {
    query = query.eq('is_published', true);
  }

  const { data, error } = await query.single();

  if (error || !data) {
    const err = new Error('Template not found');
    err.statusCode = 404;
    throw err;
  }

  return data;
};

// ── createTemplate ────────────────────────────────────────────────────────────
// Admin saves a 3D canvas state as a reusable template.
// Accepts an optional thumbnail file (canvas snapshot).
//
export const createTemplate = async ({
  name,
  stoneType,
  texture,
  decals,
  dimensions,
  isPublished,
  thumbnailBuffer,
  thumbnailMimetype,
}) => {
  if (!name?.trim() || !stoneType) {
    const err = new Error('name and stoneType are required');
    err.statusCode = 400;
    throw err;
  }

  // Generate ID early for thumbnail folder path
  const { v4: uuidv4 } = await import('uuid');
  const templateId = uuidv4();

  let thumbnailUrl = null;
  if (thumbnailBuffer && thumbnailMimetype) {
    thumbnailUrl = await uploadTemplateThumbnail({
      fileBuffer: thumbnailBuffer,
      mimetype:   thumbnailMimetype,
      templateId,
    });
  }

  const { data, error } = await supabaseAdmin
    .from('design_templates')
    .insert({
      id:           templateId,
      name:         name.trim(),
      stone_type:   stoneType,
      texture:      texture   || null,
      decals:       decals    || [],
      dimensions:   dimensions || null,
      thumbnail_url: thumbnailUrl,
      is_published: Boolean(isPublished),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

// ── updateTemplate ────────────────────────────────────────────────────────────
// Admin updates template metadata or toggles publish state.
//
export const updateTemplate = async (id, updates, thumbnailFile = null) => {
  const {
    name,
    stoneType,
    texture,
    decals,
    dimensions,
    isPublished,
  } = updates;

  const payload = {};
  if (name       !== undefined) payload.name        = name.trim();
  if (stoneType  !== undefined) payload.stone_type  = stoneType;
  if (texture    !== undefined) payload.texture     = texture;
  if (decals     !== undefined) payload.decals      = decals;
  if (dimensions !== undefined) payload.dimensions  = dimensions;
  if (isPublished !== undefined) payload.is_published = Boolean(isPublished);

  // Replace thumbnail if a new file was provided
  if (thumbnailFile?.buffer && thumbnailFile?.mimetype) {
    payload.thumbnail_url = await uploadTemplateThumbnail({
      fileBuffer: thumbnailFile.buffer,
      mimetype:   thumbnailFile.mimetype,
      templateId: id,
    });
  }

  if (Object.keys(payload).length === 0) {
    const err = new Error('No valid fields provided for update');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('design_templates')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error || !data) {
    const err = new Error('Template not found');
    err.statusCode = 404;
    throw err;
  }

  return data;
};

// ── deleteTemplate ────────────────────────────────────────────────────────────
export const deleteTemplate = async (id) => {
  const { error } = await supabaseAdmin
    .from('design_templates')
    .delete()
    .eq('id', id);

  if (error) throw error;
  return { success: true };
};