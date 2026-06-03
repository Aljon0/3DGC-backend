import { supabaseAdmin } from '../config/supabase.js';
import { uploadMessageImage } from './storage.service.js';

// ── getOrCreateConversation ───────────────────────────────────────────────────
// Ensures a conversation thread exists for a customer.
// Called automatically when a customer sends their first message.
// Safe to call multiple times — UNIQUE constraint on customer_id prevents duplicates.
//
export const getOrCreateConversation = async ({ customerId, customerName }) => {
  // Try to find existing thread first
  const { data: existing } = await supabaseAdmin
    .from('conversations')
    .select('*')
    .eq('customer_id', customerId)
    .single();

  if (existing) return existing;

  // Create new thread
  const { data, error } = await supabaseAdmin
    .from('conversations')
    .insert({ customer_id: customerId, customer_name: customerName, unread_count: 0 })
    .select()
    .single();

  if (error) throw error;
  return data;
};

// ── getConversations ──────────────────────────────────────────────────────────
// Admin only — returns all conversation threads sorted by most recent activity.
// This powers the MessageHub inbox view.
//
export const getConversations = async () => {
  const { data, error } = await supabaseAdmin
    .from('conversations')
    .select('*')
    .order('last_at', { ascending: false });

  if (error) throw error;
  return data;
};

// ── getMyConversation ─────────────────────────────────────────────────────────
// Customer only — returns their single thread.
// Creates it if it doesn't exist yet (first visit to messages page).
//
export const getMyConversation = async ({ customerId, customerName }) => {
  return getOrCreateConversation({ customerId, customerName });
};

// ── getMessages ───────────────────────────────────────────────────────────────
// Returns paginated messages for a conversation thread.
// Validates access: customers can only read their own thread.
//
// Pagination is reverse-chronological so the frontend can implement
// "load more" by fetching older pages (page 1 = most recent messages).
//
export const getMessages = async ({
  conversationId,
  requesterId,
  requesterRole,
  page  = 1,
  limit = 30,
}) => {
  // Verify the requester has access to this conversation
  await assertConversationAccess({ conversationId, requesterId, requesterRole });

  const offset = (page - 1) * limit;

  const { data, error, count } = await supabaseAdmin
    .from('messages')
    .select(`
      id,
      conversation_id,
      sender_id,
      text,
      image_url,
      read,
      created_at,
      profiles:sender_id ( id, name, role, avatar_url )
    `, { count: 'exact' })
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })   // Newest first
    .range(offset, offset + limit - 1);

  if (error) throw error;

  return {
    messages:   data.reverse(),    // Reverse so UI renders oldest-at-top naturally
    total:      count,
    page,
    totalPages: Math.ceil(count / limit),
    hasMore:    offset + limit < count,
  };
};

// ── sendMessage ───────────────────────────────────────────────────────────────
// Sends a message in a conversation thread.
// Supports text, image, or both in one message.
//
// For customers: auto-creates conversation if needed, then inserts message.
// For admin: looks up conversation by conversationId, inserts reply.
//
// The after_insert_message trigger (defined in schema) automatically:
//   - Updates conversations.last_message
//   - Updates conversations.last_at
//   - Increments conversations.unread_count
//
export const sendMessage = async ({
  senderId,
  senderName,
  senderRole,
  conversationId,     // Required for admin replies
  text,
  imageBuffer,
  imageMimetype,
}) => {
  let conversation;

  if (senderRole === 'admin') {
    // Admin replies to an existing thread — verify it exists
    const { data, error } = await supabaseAdmin
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .single();

    if (error || !data) {
      const err = new Error('Conversation not found');
      err.statusCode = 404;
      throw err;
    }
    conversation = data;
  } else {
    // Customer sends — get or create their thread
    conversation = await getOrCreateConversation({
      customerId:   senderId,
      customerName: senderName,
    });
  }

  // Validate message has content
  if (!text?.trim() && !imageBuffer) {
    const err = new Error('Message must contain text or an image');
    err.statusCode = 400;
    throw err;
  }

  // Upload image if provided
  let imageUrl = null;
  if (imageBuffer && imageMimetype) {
    imageUrl = await uploadMessageImage({
      fileBuffer:     imageBuffer,
      mimetype:       imageMimetype,
      conversationId: conversation.id,
    });
  }

  // Insert message row
  // The DB trigger handles updating conversations summary automatically
  const { data: message, error: msgError } = await supabaseAdmin
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      sender_id:       senderId,
      text:            text?.trim() || null,
      image_url:       imageUrl,
      read:            false,
    })
    .select(`
      id,
      conversation_id,
      sender_id,
      text,
      image_url,
      read,
      created_at,
      profiles:sender_id ( id, name, role, avatar_url )
    `)
    .single();

  if (msgError) throw msgError;
  return { message, conversationId: conversation.id };
};

// ── markConversationRead ──────────────────────────────────────────────────────
// Marks all unread messages in a thread as read.
// Called when a user opens a conversation.
//
// Admin opening a thread: marks customer messages as read, resets unread_count.
// Customer opening their thread: marks admin messages as read.
//
export const markConversationRead = async ({
  conversationId,
  requesterId,
  requesterRole,
}) => {
  await assertConversationAccess({ conversationId, requesterId, requesterRole });

  // Mark messages sent by the OTHER party as read
  // Admin reads customer messages; customer reads admin messages
  const { data: readerProfile } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', requesterId)
    .single();

  const otherRole = requesterRole === 'admin' ? 'customer' : 'admin';

  // Find sender IDs of the other party in this conversation
  const { data: otherSenders } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('role', otherRole);

  const otherSenderIds = (otherSenders || []).map(p => p.id);

  if (otherSenderIds.length > 0) {
    await supabaseAdmin
      .from('messages')
      .update({ read: true })
      .eq('conversation_id', conversationId)
      .eq('read', false)
      .in('sender_id', otherSenderIds);
  }

  // Reset unread_count on conversation when admin reads it
  if (requesterRole === 'admin') {
    await supabaseAdmin
      .from('conversations')
      .update({ unread_count: 0 })
      .eq('id', conversationId);
  }

  return { success: true };
};

// ── getUnreadCount ────────────────────────────────────────────────────────────
// Returns total unread messages across all conversations.
// Used by the admin notification badge in the sidebar.
//
export const getUnreadCount = async () => {
  const { data, error } = await supabaseAdmin
    .from('conversations')
    .select('unread_count');

  if (error) throw error;

  const total = (data || []).reduce((sum, c) => sum + (c.unread_count || 0), 0);
  return { total };
};

// ── assertConversationAccess ──────────────────────────────────────────────────
// Internal guard. Throws 403 if the requester has no access to the thread.
// Admin has access to all threads. Customer only to their own.
//
const assertConversationAccess = async ({
  conversationId,
  requesterId,
  requesterRole,
}) => {
  if (requesterRole === 'admin') return;   // Admin sees everything

  const { data, error } = await supabaseAdmin
    .from('conversations')
    .select('id, customer_id')
    .eq('id', conversationId)
    .single();

  if (error || !data) {
    const err = new Error('Conversation not found');
    err.statusCode = 404;
    throw err;
  }

  if (data.customer_id !== requesterId) {
    const err = new Error('You do not have access to this conversation');
    err.statusCode = 403;
    throw err;
  }
};