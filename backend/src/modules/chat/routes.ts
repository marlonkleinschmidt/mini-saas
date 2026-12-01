// §14.10 — /api/chat (conversas e mensagens do próprio usuário). O envio e o "tentar novamente"
// disparam o LLM no worker: limite próprio por usuário (§11.8, CHAT_RATE_LIMIT_PER_MINUTE).
import {
  chatMessagesQuerySchema,
  chatSendSchema,
  conversationListQuerySchema,
  conversationUpdateSchema,
  idParamsSchema,
} from '@mini-saas/shared';
import { Router } from 'express';

import { authenticate } from '../../core/middlewares/authenticate.js';
import { authorize } from '../../core/middlewares/authorize.js';
import { rateLimits } from '../../core/middlewares/rate-limit.js';
import { validate } from '../../core/middlewares/validate.js';

import { chatController as controller } from './controller.js';

export const chatRouter = Router();

chatRouter.use(authenticate, rateLimits.authenticated, authorize('chat:use'));

chatRouter.post('/', rateLimits.chat, validate({ body: chatSendSchema }), controller.send);
chatRouter.post(
  '/messages/:id/retry',
  rateLimits.chat,
  validate({ params: idParamsSchema }),
  controller.retry,
);
chatRouter.get(
  '/conversations',
  validate({ query: conversationListQuerySchema }),
  controller.listConversations,
);
chatRouter.get(
  '/conversations/:id',
  validate({ params: idParamsSchema }),
  controller.getConversation,
);
chatRouter.patch(
  '/conversations/:id',
  validate({ params: idParamsSchema, body: conversationUpdateSchema }),
  controller.renameConversation,
);
chatRouter.delete(
  '/conversations/:id',
  validate({ params: idParamsSchema }),
  controller.deleteConversation,
);
chatRouter.get(
  '/conversations/:id/messages',
  validate({ params: idParamsSchema, query: chatMessagesQuerySchema }),
  controller.listMessages,
);
