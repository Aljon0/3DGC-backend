import * as ChatService from '../services/chat.service.js';

// ── GET /api/chat/conversations ───────────────────────────────────────────────
// Admin: all threads sorted by latest activity.
// Customer: their single thread (created if needed).
//
export const getConversations = async (req, res, next) => {
  try {
    if (req.user.role === 'admin') {
      const conversations = await ChatService.getConversations();
      return res.status(200).json({ conversations });
    }

    // Customer — get or create their thread
    const conversation = await ChatService.getMyConversation({
      customerId:   req.user.id,
      customerName: req.user.name,
    });

    res.status(200).json({ conversation });
  } catch (err) {
    next(err);
  }
};

// ── GET /api/chat/conversations/:id/messages ──────────────────────────────────
// Paginated message history for a thread.
// Customers can only access their own conversation id.
//
// Query params: page, limit
//
export const getMessages = async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 30);

    const result = await ChatService.getMessages({
      conversationId: req.params.id,
      requesterId:    req.user.id,
      requesterRole:  req.user.role,
      page,
      limit,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

// ── POST /api/chat/send ───────────────────────────────────────────────────────
// Send a message. Supports text and/or image attachment.
// Accepts multipart/form-data.
//
// Customer body fields: text (optional if image provided)
// Admin body fields:    conversationId (required), text (optional if image provided)
//
export const sendMessage = async (req, res, next) => {
  try {
    const { text, conversationId } = req.body;

    // Admin must specify which conversation they're replying to
    if (req.user.role === 'admin' && !conversationId) {
      return res.status(400).json({
        error: 'conversationId is required for admin messages',
      });
    }

    // Must have text or image
    if (!text?.trim() && !req.file) {
      return res.status(400).json({
        error: 'Message must contain text or an image attachment',
      });
    }

    const result = await ChatService.sendMessage({
      senderId:       req.user.id,
      senderName:     req.user.name,
      senderRole:     req.user.role,
      conversationId: conversationId || null,
      text:           text           || null,
      imageBuffer:    req.file?.buffer   || null,
      imageMimetype:  req.file?.mimetype || null,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

// ── PATCH /api/chat/conversations/:id/read ────────────────────────────────────
// Mark all messages in a thread as read.
// Called when the user opens a conversation panel.
//
export const markRead = async (req, res, next) => {
  try {
    const result = await ChatService.markConversationRead({
      conversationId: req.params.id,
      requesterId:    req.user.id,
      requesterRole:  req.user.role,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

// ── GET /api/chat/unread ──────────────────────────────────────────────────────
// Admin only. Total unread count across all threads.
// Polled every 5 seconds by the sidebar notification badge.
//
export const getUnreadCount = async (req, res, next) => {
  try {
    const result = await ChatService.getUnreadCount();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};