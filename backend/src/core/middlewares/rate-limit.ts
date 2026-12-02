// §11.8 — rate limits com contadores no redis_cache (compartilhados entre réplicas da api).
// 429 no formato padrão com header Retry-After.
import { ipKeyGenerator, rateLimit, type AugmentedRequest, type Options } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';

import { RateLimitError } from '../../base/errors/index.js';
import { config } from '../config.js';
import { getRedisCache } from '../redis.js';

import type { Request, RequestHandler } from 'express';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

type KeyGenerator = (req: Request) => string;

const clientIp: KeyGenerator = (req) => ipKeyGenerator(req.ip ?? 'unknown');

/** Email do body normalizado como no `emailSchema` (o limitador roda antes da validação). */
const bodyEmail: KeyGenerator = (req) => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
};

function createLimiter(
  name: string,
  windowMs: number,
  limit: number,
  keyGenerator: KeyGenerator,
  extra: Partial<Options> = {},
): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // redis_cache fora do ar não derruba a api: o limite é uma defesa adicional.
    passOnStoreError: true,
    store: new RedisStore({
      prefix: `rl:${name}:`,
      sendCommand: (command: string, ...args: string[]) =>
        getRedisCache().call(command, ...args) as Promise<RedisReply>,
    }),
    handler: (req, res, next) => {
      const resetTime = (req as AugmentedRequest).rateLimit?.resetTime;
      const seconds = resetTime ? Math.ceil((resetTime.getTime() - Date.now()) / 1_000) : 60;
      res.setHeader('Retry-After', String(Math.max(1, seconds)));
      next(new RateLimitError());
    },
    ...extra,
  });
}

export const rateLimits = {
  // Só tentativas que falham contam: o 11º erro na janela recebe 429.
  login: createLimiter('login', 15 * MINUTE, 10, (req) => `${clientIp(req)}:${bodyEmail(req)}`, {
    skipSuccessfulRequests: true,
  }),
  register: createLimiter('register', HOUR, 5, clientIp),
  refresh: createLimiter('refresh', MINUTE, 30, clientIp),
  forgotPassword: createLimiter(
    'forgot-password',
    HOUR,
    5,
    (req) => `${clientIp(req)}:${bodyEmail(req)}`,
  ),
  resetPassword: createLimiter('reset-password', 15 * MINUTE, 10, clientIp),
  acceptInvitation: createLimiter('accept-invitation', 15 * MINUTE, 10, clientIp),
  /** Uploads e disparos de tarefas (PDF, resumo por IA, importação): 10/min por usuário. */
  uploads: createLimiter('uploads', MINUTE, 10, (req) => req.auth?.userId ?? clientIp(req)),
  /** Envio de mensagem ao agente (e "tentar novamente"): CHAT_RATE_LIMIT_PER_MINUTE por usuário. */
  chat: createLimiter(
    'chat',
    MINUTE,
    config.CHAT_RATE_LIMIT_PER_MINUTE,
    (req) => req.auth?.userId ?? clientIp(req),
  ),
  /** Demais rotas autenticadas (após `authenticate`). */
  authenticated: createLimiter('user', MINUTE, 300, (req) => req.auth?.userId ?? clientIp(req)),
};
