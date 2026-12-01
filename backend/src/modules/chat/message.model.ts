// §12.9 — chat_messages (coleção de tenant). A mensagem do assistente nasce `pending` na api e é
// preenchida pelo worker (`chat.reply`): `streaming` com conteúdo parcial persistido a cada 1 s,
// depois `completed` (ou `failed` com mensagem amigável). `checkpointId` guarda o checkpoint do
// LangGraph ao fim de uma resposta concluída: o turno seguinte parte dele (§10.6).
import {
  CHAT_ASSISTANT_MESSAGE_MAX_LENGTH,
  CHAT_MESSAGE_ROLES,
  CHAT_MESSAGE_STATUSES,
  type ChatMessageRole,
  type ChatMessageStatus,
} from '@mini-saas/shared';
import { model, Schema, type HydratedDocument, type Types } from 'mongoose';

import { createTenantSchema } from '../../base/mongoose/base-schema.js';

export interface ToolCallRecord {
  name: string;
  args: Record<string, unknown>;
  resultCount: number;
  durationMs: number;
}

export interface MessageUsage {
  inputTokens: number;
  outputTokens: number;
  model: string;
}

export interface MessageError {
  code: string;
  message: string;
}

export interface ChatMessage {
  tenantId: Types.ObjectId;
  conversationId: Types.ObjectId;
  userId: Types.ObjectId;
  role: ChatMessageRole;
  content: string;
  status: ChatMessageStatus;
  productRefs: Types.ObjectId[];
  toolCalls: ToolCallRecord[];
  usage: MessageUsage | null;
  jobId: string | null;
  checkpointId: string | null;
  error: MessageError | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ChatMessageDocument = HydratedDocument<ChatMessage>;

const messageSchema = createTenantSchema<ChatMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      immutable: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    role: { type: String, enum: CHAT_MESSAGE_ROLES, required: true, immutable: true },
    // user ≤ 2000 (validado na entrada); assistant ≤ 20000 (truncado pelo worker).
    content: { type: String, default: '', maxlength: CHAT_ASSISTANT_MESSAGE_MAX_LENGTH },
    status: { type: String, enum: CHAT_MESSAGE_STATUSES, required: true },
    productRefs: { type: [{ type: Schema.Types.ObjectId, ref: 'Product' }], default: [] },
    toolCalls: {
      type: [
        new Schema<ToolCallRecord>(
          {
            name: { type: String, required: true },
            args: { type: Schema.Types.Mixed, default: {} },
            resultCount: { type: Number, required: true, min: 0 },
            durationMs: { type: Number, required: true, min: 0 },
          },
          { _id: false, strict: 'throw' },
        ),
      ],
      default: [],
    },
    usage: {
      type: new Schema<MessageUsage>(
        {
          inputTokens: { type: Number, required: true, min: 0 },
          outputTokens: { type: Number, required: true, min: 0 },
          model: { type: String, required: true },
        },
        { _id: false, strict: 'throw' },
      ),
      default: null,
    },
    jobId: { type: String, default: null },
    checkpointId: { type: String, default: null },
    error: {
      type: new Schema<MessageError>(
        { code: { type: String, required: true }, message: { type: String, required: true } },
        { _id: false, strict: 'throw' },
      ),
      default: null,
    },
  },
  { collection: 'chat_messages', hidden: ['checkpointId', 'jobId'] },
);

messageSchema.index({ tenantId: 1, conversationId: 1, createdAt: 1 });
messageSchema.index({ tenantId: 1, userId: 1, createdAt: -1 });
// Recuperação de respostas presas (`chat.stuck-recovery`).
messageSchema.index({ tenantId: 1, status: 1, updatedAt: 1 });

export const ChatMessageModel = model<ChatMessage>('ChatMessage', messageSchema);
