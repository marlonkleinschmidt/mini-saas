// §15.2 — nomes das filas BullMQ (kebab-case) e dos jobs.
export const QUEUE_NAMES = ['ai', 'email', 'reports', 'imports', 'maintenance'] as const;
export type QueueName = (typeof QUEUE_NAMES)[number];

export const JOB_NAMES = {
  chatReply: 'chat.reply',
  aiCatalogSummary: 'ai.catalog-summary',
  reportProductsPdf: 'report.products-pdf',
  importProductsCsv: 'import.products-csv',
  emailSend: 'email.send',
  tokensCleanup: 'tokens.cleanup',
  mediaOrphansCleanup: 'media.orphans-cleanup',
  tasksPrune: 'tasks.prune',
  chatStuckRecovery: 'chat.stuck-recovery',
} as const;
export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

// §19 — templates de email.
export const EMAIL_TEMPLATES = [
  'welcome',
  'invitation',
  'password-reset',
  'password-changed',
  'invitation-accepted',
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];
