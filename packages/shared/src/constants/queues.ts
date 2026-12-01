// §15.2 — nomes das filas BullMQ (kebab-case) e dos jobs. As demais filas (`ai`, `reports`,
// `imports`) entram com as sprints que as utilizam.
export const QUEUE_NAMES = ['email', 'maintenance'] as const;
export type QueueName = (typeof QUEUE_NAMES)[number];

export const JOB_NAMES = {
  emailSend: 'email.send',
  tokensCleanup: 'tokens.cleanup',
  mediaOrphansCleanup: 'media.orphans-cleanup',
  tasksPrune: 'tasks.prune',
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
