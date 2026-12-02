// ÚNICO leitor de process.env do backend (§9.1; regra ESLint `no-restricted-properties`).
// api, worker e scheduler compartilham este schema: chaves que só alguns serviços usam são opcionais
// aqui e exigidas sob demanda com requireConfig() no módulo que as consome (§9.4).
import { existsSync, readFileSync } from 'node:fs';

import { z } from 'zod';

// Chaves sensíveis aceitam a convenção <VAR>_FILE (Docker Secrets); se ambas existirem, _FILE vence.
const SECRET_KEYS = [
  'MONGO_APP_PASSWORD',
  'REDIS_QUEUE_PASSWORD',
  'REDIS_CACHE_PASSWORD',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'CSRF_SECRET',
  'MEDIA_SIGNING_SECRET',
  'OPENAI_API_KEY',
  'SMTP_PASSWORD',
] as const;

function resolveEnv(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const resolved: Record<string, string | undefined> = {};
  // `KEY=` vazio no env_file do Docker equivale a ausente (permite defaults e opcionais).
  for (const [key, value] of Object.entries(env)) {
    resolved[key] = value === '' ? undefined : value;
  }
  for (const key of SECRET_KEYS) {
    const filePath = env[`${key}_FILE`];
    if (filePath && existsSync(filePath)) {
      const value = readFileSync(filePath, 'utf8').trim();
      resolved[key] = value === '' ? undefined : value;
    }
  }
  return resolved;
}

const csv = z.string().transform((value) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
);

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');
const port = z.coerce.number().int().min(1).max(65535);
const positiveInt = z.coerce.number().int().positive();
const signingSecret = z.string().min(64, 'Use ao menos 64 caracteres');

// Origem sem caminho; `*.` permite exatamente um nível de subdomínio (§9.1).
const ORIGIN_PATTERN = /^(https?):\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/;
const HOSTNAME_PATTERN = /^\.?[a-z0-9-]+(\.[a-z0-9-]+)*$/;

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production']).default('development'),
    PORT: port.default(3000),
    APP_URL: z.url({ protocol: /^https?$/ }),
    ALLOWED_HOSTS: csv
      .transform((hosts) => hosts.map((host) => host.toLowerCase()))
      .refine((hosts) => hosts.length > 0, 'Informe ao menos um host')
      .refine(
        (hosts) => hosts.every((host) => HOSTNAME_PATTERN.test(host)),
        'Use apenas hostnames (sem esquema, caminho ou porta)',
      ),
    CORS_ORIGINS: csv
      .transform((origins) => origins.map((origin) => origin.toLowerCase()))
      .refine(
        (origins) => origins.every((origin) => ORIGIN_PATTERN.test(origin)),
        'Use origens no formato esquema://host[:porta], opcionalmente https://*.dominio',
      ),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    MONGO_HOST: z.string().min(1),
    MONGO_PORT: port.default(27017),
    MONGO_DB: z.string().min(1),
    MONGO_REPLICA_SET: z.string().min(1).default('rs0'),
    MONGO_APP_USER: z.string().min(1),
    MONGO_APP_PASSWORD: z.string().min(1),

    REDIS_QUEUE_HOST: z.string().min(1),
    REDIS_QUEUE_PORT: port.default(6379),
    REDIS_QUEUE_PASSWORD: z.string().min(1),
    REDIS_CACHE_HOST: z.string().min(1),
    REDIS_CACHE_PORT: port.default(6379),
    REDIS_CACHE_PASSWORD: z.string().min(1).optional(),

    JWT_ACCESS_SECRET: signingSecret.optional(),
    JWT_REFRESH_SECRET: signingSecret.optional(),
    JWT_ACCESS_TTL: z
      .string()
      .regex(/^\d+[smhd]$/, 'Use o formato <número><s|m|h|d>, ex.: 15m')
      .default('15m'),
    JWT_REFRESH_TTL_DAYS: positiveInt.default(30),
    CSRF_SECRET: signingSecret.optional(),

    MEDIA_ROOT: z.string().min(1).default('/data/media'),
    MEDIA_MAX_UPLOAD_MB: positiveInt.default(5),
    IMPORT_MAX_UPLOAD_MB: positiveInt.default(10),
    MEDIA_SIGNING_SECRET: signingSecret.optional(),
    MEDIA_SIGNED_URL_TTL_SECONDS: positiveInt.default(900),

    OPENAI_API_KEY: z.string().min(1).optional(),
    OPENAI_MODEL: z.string().min(1).default('gpt-5.5-mini'),
    AI_MAX_HISTORY_MESSAGES: positiveInt.default(20),
    CHAT_RATE_LIMIT_PER_MINUTE: positiveInt.default(20),

    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: port.default(587),
    SMTP_SECURE: booleanString.default(false),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_FROM: z.string().min(1).optional(),

    WORKER_CONCURRENCY_AI: positiveInt.default(5),
    WORKER_CONCURRENCY_DEFAULT: positiveInt.default(5),
    WAIT_FOR_DEPS_TIMEOUT_SECONDS: positiveInt.default(120),
  })
  .superRefine((env, ctx) => {
    // http:// só é aceito em desenvolvimento (§9.1).
    if (env.NODE_ENV !== 'production') return;
    env.CORS_ORIGINS.forEach((origin, index) => {
      if (!origin.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS', index],
          message: 'Produção exige origens https://',
        });
      }
    });
    if (!env.APP_URL.startsWith('https://')) {
      ctx.addIssue({ code: 'custom', path: ['APP_URL'], message: 'Produção exige https://' });
    }
    // A api só roda atrás de proxy (§11.7): com 0, req.ip seria o IP do Traefik para todo cliente
    // e os rate limits por IP bloqueariam todos juntos.
    if (env.TRUST_PROXY < 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['TRUST_PROXY'],
        message: 'Produção exige ao menos 1 (2 com o proxy do Cloudflare)',
      });
    }
  });

export type AppConfig = z.infer<typeof schema>;

function loadConfig(): AppConfig {
  const result = schema.safeParse(resolveEnv(process.env));
  if (result.success) return result.data;

  // O logger depende da config; por isso o erro vai direto para stderr. Nunca imprime valores.
  const lines = result.error.issues.map((issue) => {
    const [key] = issue.path;
    return `  - ${String(key ?? '(raiz)')}: ${issue.message}`;
  });
  console.error(`Configuração inválida. Verifique as variáveis de ambiente:\n${lines.join('\n')}`);
  process.exit(1);
}

export const config = loadConfig();
export const isProduction = config.NODE_ENV === 'production';

// §11.1 — os prefixos __Host-/__Secure- exigem HTTPS: em desenvolvimento (http) ficam sem prefixo.
export const cookieNames = isProduction
  ? {
      access: '__Host-access_token',
      refresh: '__Secure-refresh_token',
      csrf: '__Host-csrf_token',
    }
  : { access: 'access_token', refresh: 'refresh_token', csrf: 'csrf_token' };

const DURATION_UNIT_MS = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** Duração de JWT_ACCESS_TTL (ex.: "15m") em ms — expiração do cookie do access token. */
export const accessTokenTtlMs =
  Number.parseInt(config.JWT_ACCESS_TTL, 10) *
  DURATION_UNIT_MS[config.JWT_ACCESS_TTL.slice(-1) as keyof typeof DURATION_UNIT_MS];

export const refreshTokenTtlMs = config.JWT_REFRESH_TTL_DAYS * DURATION_UNIT_MS.d;

type OptionalKey = {
  [K in keyof AppConfig]-?: undefined extends AppConfig[K] ? K : never;
}[keyof AppConfig];

/** Exige, no momento do uso, uma chave que é opcional para os demais serviços (§9.4). */
export function requireConfig<K extends OptionalKey>(key: K): NonNullable<AppConfig[K]> {
  const value = config[key];
  if (value === undefined || value === null) {
    throw new Error(`Configuração ausente: ${key} (defina ${key} ou ${key}_FILE).`);
  }
  return value;
}
