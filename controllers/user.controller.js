import * as UserService from '../services/user.service.js';

// ── POST /api/users/sync ──────────────────────────────────────────────────────
// Called by the frontend immediately after Supabase Auth signUp or signIn.
// Ensures the public.profiles row exists before any other API call is made.
//
// Expected body: { name, email }
// The user id comes from req.user (set by verifyToken), never from the body.
//
export const syncUser = async (req, res, next) => {
  try {
    const { name, email } = req.body;

    if (!name || !email) {
      return res.status(400).json({ error: 'name and email are required' });
    }

    const profile = await UserService.syncUser({
      id:    req.user.id,
      name:  name.trim(),
      email: email.trim().toLowerCase(),
    });

    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/users/me ─────────────────────────────────────────────────────────
// Returns the authenticated user's own profile.
// Useful on app load to rehydrate Zustand auth store.
//
export const getMe = async (req, res, next) => {
  try {
    const profile = await UserService.getUserById(req.user.id);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/users/me ───────────────────────────────────────────────────────
// Lets a customer update their display name.
// Avatar URL update is handled separately via /api/users/me/avatar
// after the file is uploaded to storage.
//
export const updateMe = async (req, res, next) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }

    const profile = await UserService.updateProfile(req.user.id, { name });
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/admin/users ──────────────────────────────────────────────────────
// Admin only. Paginated list of all customer accounts.
//
// Query params:
//   search  — partial match on name or email
//   page    — page number (default 1)
//   limit   — rows per page (default 20, max 100)
//
export const getAllUsers = async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const search = req.query.search || '';

    const result = await UserService.getAllUsers({ search, page, limit });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/admin/users/:id/ban ────────────────────────────────────────────
// Admin only. Ban or unban a customer account.
//
// Expected body: { status: 'banned' | 'active' }
//
export const setUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'status is required (active | banned)' });
    }

    // Prevent admin from banning themselves
    if (id === req.user.id) {
      return res.status(400).json({ error: 'You cannot change your own account status' });
    }

    const updated = await UserService.setUserStatus(id, status);
    res.status(200).json({ user: updated });
  } catch (err) {
    next(err);
  }
};