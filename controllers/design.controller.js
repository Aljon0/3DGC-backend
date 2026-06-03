import * as DesignService from '../services/design.service.js';

// ── Elements ──────────────────────────────────────────────────────────────────

export const getElements = async (req, res, next) => {
  try {
    const elements = await DesignService.getElements({
      category:  req.query.category,
      stoneType: req.query.stoneType,   // ← make sure this line exists
    });
    res.status(200).json({ elements });
  } catch (err) {
    next(err);
  }
};

// Expects multipart/form-data: asset (file) + name + category
export const createElement = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Asset file is required' });
    }
    const { name, category, stoneType } = req.body;
    const element = await DesignService.createElement({
      name,
      category,
      stoneType: stoneType || null,    // ← add this
      fileBuffer: req.file.buffer,
      mimetype:   req.file.mimetype,
    });
    res.status(201).json({ element });
  } catch (err) {
    next(err);
  }
};

export const deleteElement = async (req, res, next) => {
  try {
    await DesignService.deleteElement(req.params.id);
    res.status(200).json({ success: true });
  } catch (err) { next(err); }
};

// ── Templates ─────────────────────────────────────────────────────────────────

export const getTemplates = async (req, res, next) => {
  try {
    const templates = await DesignService.getTemplates({
      isAdmin:   req.user.role === 'admin',
      stoneType: req.query.stoneType,
    });
    res.status(200).json({ templates });
  } catch (err) { next(err); }
};

export const getTemplateById = async (req, res, next) => {
  try {
    const template = await DesignService.getTemplateById(
      req.params.id,
      req.user.role === 'admin'
    );
    res.status(200).json({ template });
  } catch (err) { next(err); }
};

// Expects multipart/form-data:
//   asset (file, optional) — thumbnail snapshot
//   templateData (JSON string) — canvas state
export const createTemplate = async (req, res, next) => {
  try {
    let templateData;
    try {
      templateData = JSON.parse(req.body.templateData);
    } catch {
      return res.status(400).json({ error: 'templateData must be a valid JSON string' });
    }

    const template = await DesignService.createTemplate({
      ...templateData,
      thumbnailBuffer:  req.file?.buffer   || null,
      thumbnailMimetype: req.file?.mimetype || null,
    });

    res.status(201).json({ template });
  } catch (err) { next(err); }
};

export const updateTemplate = async (req, res, next) => {
  try {
    // Updates may arrive as plain JSON (no file) or multipart (with new thumbnail)
    const updates = req.body.templateData
      ? JSON.parse(req.body.templateData)
      : req.body;

    const template = await DesignService.updateTemplate(
      req.params.id,
      updates,
      req.file ? { buffer: req.file.buffer, mimetype: req.file.mimetype } : null
    );

    res.status(200).json({ template });
  } catch (err) { next(err); }
};

export const deleteTemplate = async (req, res, next) => {
  try {
    await DesignService.deleteTemplate(req.params.id);
    res.status(200).json({ success: true });
  } catch (err) { next(err); }
};