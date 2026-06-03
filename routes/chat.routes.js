import { Router } from 'express';
import { verifyToken }                 from '../middleware/auth.middleware.js';
import { requireActive, requireAdmin } from '../middleware/rbac.middleware.js';
import { uploadMessage }               from '../middleware/upload.middleware.js';
import * as ChatController             from '../controllers/chat.controller.js';

const router = Router();

const auth      = [verifyToken, requireActive];
const adminOnly = [verifyToken, requireActive, requireAdmin];

// Admin: all threads. Customer: their own thread (auto-created).
router.get(
  '/conversations',
  ...auth,
  ChatController.getConversations
);

// Paginated message history for a thread
router.get(
  '/conversations/:id/messages',
  ...auth,
  ChatController.getMessages
);

// Send a message (text and/or image) — multipart/form-data
router.post(
  '/send',
  ...auth,
  uploadMessage,
  ChatController.sendMessage
);

// Mark all messages in a thread as read
router.patch(
  '/conversations/:id/read',
  ...auth,
  ChatController.markRead
);

// Unread count for admin sidebar badge
router.get(
  '/unread',
  ...adminOnly,
  ChatController.getUnreadCount
);

export default router;