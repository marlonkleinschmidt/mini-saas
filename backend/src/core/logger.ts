// §23.4 — logger base (pino). JSON em stdout em produção; pino-pretty em desenvolvimento.
import { pino } from 'pino';

import { getContext } from '../base/context/tenant-context.js';

import { config, isProduction } from './config.js';

export const logger = pino({
  level: config.LOG_LEVEL,
  base: undefined,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      '*.password',
      '*.newPassword',
      '*.currentPassword',
      '*.token',
      '*.tokenHash',
      '*.passwordHash',
      '*.apiKey',
      '*.secret',
    ],
    censor: '[redacted]',
  },
  // Injeta o contexto do ALS em todo log, inclusive fora do HTTP (workers, scripts).
  mixin() {
    const ctx = getContext();
    if (!ctx) return {};
    return {
      requestId: ctx.requestId,
      ...(ctx.tenantId && { tenantId: ctx.tenantId }),
      ...(ctx.userId && { userId: ctx.userId }),
    };
  },
  ...(!isProduction && {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l', ignore: 'pid,hostname' },
    },
  }),
});
