import { supabaseAdmin } from '../config/supabase.js';

// ── syncUser ──────────────────────────────────────────────────────────────────
// Called by POST /api/users/sync after every login/registration.
// NEVER overwrites role or status — only sets them on first creation.
//
export const syncUser = async ({ id, name, email, avatarUrl = null }) => {
  // Check if profile already exists
  const { data: existing } = await supabaseAdmin
    .from('profiles')
    .select('id, role, status')
    .eq('id', id)
    .single();

  // Profile exists — only update name and avatar, NEVER touch role or status
  if (existing) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update({
        name,
        avatar_url: avatarUrl,
      })
      .eq('id', id)
      .select('id, name, email, role, status, avatar_url, created_at')
      .single();

    if (error) throw error;
    return data;
  }

  // New user — insert with default customer role
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .insert({
      id,
      name,
      email,
      avatar_url:  avatarUrl,
      role:        'customer',   // default — manually change in Supabase for admin
      status:      'active',
    })
    .select('id, name, email, role, status, avatar_url, created_at')
    .single();

  if (error) throw error;
  return data;
};

// ── getUserById ───────────────────────────────────────────────────────────────
export const getUserById = async (id) => {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, name, email, role, status, avatar_url, created_at')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
};

// ── getAllUsers ───────────────────────────────────────────────────────────────
export const getAllUsers = async ({ search = '', page = 1, limit = 20 } = {}) => {
  const offset = (page - 1) * limit;

  let query = supabaseAdmin
    .from('profiles')
    .select('id, name, email, role, status, avatar_url, created_at', { count: 'exact' })
    .eq('role', 'customer')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search.trim()) {
    query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) throw error;

  return {
    users:      data,
    total:      count,
    page,
    totalPages: Math.ceil(count / limit),
  };
};

// ── setUserStatus ─────────────────────────────────────────────────────────────
export const setUserStatus = async (targetId, status) => {
  if (!['active', 'banned'].includes(status)) {
    const err = new Error('Status must be active or banned');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({ status })
    .eq('id', targetId)
    .eq('role', 'customer')
    .select('id, name, email, status')
    .single();

  if (error) throw error;

  if (!data) {
    const err = new Error('User not found or cannot be modified');
    err.statusCode = 404;
    throw err;
  }

  return data;
};

// ── updateProfile ─────────────────────────────────────────────────────────────
export const updateProfile = async (id, { name, avatarUrl }) => {
  const updates = {};
  if (name)      updates.name       = name.trim();
  if (avatarUrl) updates.avatar_url = avatarUrl;

  if (Object.keys(updates).length === 0) {
    const err = new Error('No valid fields provided for update');
    err.statusCode = 400;
    throw err;
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update(updates)
    .eq('id', id)
    .select('id, name, email, role, status, avatar_url')
    .single();

  if (error) throw error;
  return data;
};