// §12.8 — conversations (coleção de tenant): conversa de um usuário com o agente. `status`
// `responding` bloqueia novo envio na mesma conversa (409) até a resposta terminar.
import {
  CONVERSATION_STATUSES,
  CONVERSATION_TITLE_MAX_LENGTH,
  type ConversationStatus,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface Conversation {
  tenantId: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  lastMessageAt: Date;
  messageCount: number;
  status: ConversationStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationDocument = HydratedDocument<Conversation>;

const conversationSchema = createTenantSchema<Conversation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: CONVERSATION_TITLE_MAX_LENGTH,
    },
    lastMessageAt: { type: Date, required: true },
    messageCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: CONVERSATION_STATUSES, default: 'idle', required: true },
  },
  { collection: 'conversations' },
);

conversationSchema.index({ tenantId: 1, userId: 1, lastMessageAt: -1, _id: -1 });

export const ConversationModel = model<Conversation>('Conversation', conversationSchema);
