import { z } from 'zod';

import { INVITABLE_ROLES } from '../constants/roles.js';

import { emailSchema, objectIdSchema } from './common.js';
import { catalogSummarySchema, productsPdfReportSchema } from './tasks.js';

// §10.4 / §15.3 — payloads dos jobs, validados de novo no worker pelo `createProcessor`.
// `idempotencyKey` compõe o `jobId` do BullMQ, que não aceita ":" em ids customizados.
export const baseJobDataSchema = z.object({
  tenantId: objectIdSchema.optional(),
  userId: objectIdSchema.optional(),
  requestId: z.string().min(1).max(100),
  taskId: objectIdSchema.optional(),
  idempotencyKey: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[A-Za-z0-9._-]+$/),
  platform: z.boolean().optional(),
});

const text = z.string().min(1).max(200);
const appLink = z.url({ protocol: /^https?$/ });
const isoDate = z.iso.datetime();

// §19 — variáveis de cada template (todas escapadas na renderização).
export const emailVariablesSchemas = {
  welcome: z.object({ name: text, companyName: text, productsUrl: appLink }).strict(),
  invitation: z
    .object({
      inviterName: text,
      companyName: text,
      role: z.enum(INVITABLE_ROLES),
      acceptUrl: appLink,
      expiresAt: isoDate,
    })
    .strict(),
  'password-reset': z.object({ name: text, resetUrl: appLink }).strict(),
  'password-changed': z
    .object({ name: text, changedAt: isoDate, forgotPasswordUrl: appLink })
    .strict(),
  'invitation-accepted': z
    .object({
      inviterName: text,
      memberName: text,
      memberEmail: emailSchema,
      companyName: text,
      teamUrl: appLink,
    })
    .strict(),
} as const;

const emailJob = <T extends keyof typeof emailVariablesSchemas>(template: T) =>
  baseJobDataSchema.extend({
    template: z.literal(template),
    to: emailSchema,
    variables: emailVariablesSchemas[template],
  });

// `email.send` (§15.3).
export const emailJobSchema = z.discriminatedUnion('template', [
  emailJob('welcome'),
  emailJob('invitation'),
  emailJob('password-reset'),
  emailJob('password-changed'),
  emailJob('invitation-accepted'),
]);

// §15.3 / §17.4 — `chat.reply`: sempre de um usuário de um tenant (`jobId = chat-{assistantMessageId}`).
export const chatReplyJobSchema = baseJobDataSchema.extend({
  tenantId: objectIdSchema,
  userId: objectIdSchema,
  conversationId: objectIdSchema,
  userMessageId: objectIdSchema,
  assistantMessageId: objectIdSchema,
});

// §15.3 — jobs de tarefas (`background_tasks`): sempre de um usuário de um tenant, `jobId = taskId`.
const taskJobSchema = baseJobDataSchema.extend({
  tenantId: objectIdSchema,
  userId: objectIdSchema,
  taskId: objectIdSchema,
});

// `report.products-pdf` (§20.1).
export const productsPdfJobSchema = taskJobSchema.extend({ filters: productsPdfReportSchema });

// `import.products-csv` (§20.2): o CSV já está em media (`kind: 'import'`).
export const productsCsvImportJobSchema = taskJobSchema.extend({ mediaFileId: objectIdSchema });

// `ai.catalog-summary` (§17.5).
export const catalogSummaryJobSchema = taskJobSchema.extend(catalogSummarySchema.shape);

// §15.3 — jobs de manutenção (`tokens.cleanup` etc.): agendados pelo scheduler, sempre de plataforma.
export const maintenanceJobSchema = baseJobDataSchema.extend({ platform: z.literal(true) });

export type BaseJobData = z.infer<typeof baseJobDataSchema>;
export type EmailJobData = z.infer<typeof emailJobSchema>;
export type EmailVariables<T extends EmailJobData['template']> = Extract<
  EmailJobData,
  { template: T }
>['variables'];
export type MaintenanceJobData = z.infer<typeof maintenanceJobSchema>;
export type ChatReplyJobData = z.infer<typeof chatReplyJobSchema>;
export type ProductsPdfJobData = z.infer<typeof productsPdfJobSchema>;
export type ProductsCsvImportJobData = z.infer<typeof productsCsvImportJobSchema>;
export type CatalogSummaryJobData = z.infer<typeof catalogSummaryJobSchema>;
