// §14.10 — controller do chat (sempre do usuário da sessão). Envio e "tentar novamente" respondem
// 202: a resposta do agente chega pelo socket.
import { BaseController } from '../../base/http/base-controller.js';
import { getAuth } from '../../core/middlewares/authenticate.js';

import { chatService, type ChatService } from './service.js';

import type {
  ChatMessagesQuery,
  ChatSendInput,
  ConversationListQuery,
  ConversationUpdateInput,
  IdParams,
} from '@mini-saas/shared';
import type { RequestHandler } from 'express';

class ChatController extends BaseController<ChatService> {
  send: RequestHandler = async (req, res) => {
    const input = req.validated.body as ChatSendInput;
    this.accepted(res, await this.service.send(getAuth(req), input));
  };

  retry: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.accepted(res, await this.service.retry(getAuth(req), id));
  };

  listConversations: RequestHandler = async (req, res) => {
    const query = req.validated.query as ConversationListQuery;
    this.paginated(res, await this.service.listConversations(getAuth(req), query));
  };

  getConversation: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    this.ok(res, await this.service.getConversation(getAuth(req), id));
  };

  renameConversation: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const input = req.validated.body as ConversationUpdateInput;
    this.ok(res, await this.service.renameConversation(getAuth(req), id, input));
  };

  deleteConversation: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    await this.service.deleteConversation(getAuth(req), id);
    this.noContent(res);
  };

  listMessages: RequestHandler = async (req, res) => {
    const { id } = req.validated.params as IdParams;
    const query = req.validated.query as ChatMessagesQuery;
    res.status(200).json(await this.service.listMessages(getAuth(req), id, query));
  };
}

export const chatController = new ChatController(chatService);
