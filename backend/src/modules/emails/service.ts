// §19 — envio de emails SEMPRE assíncrono: os services só enfileiram `email.send` na fila `email`;
// quem fala SMTP é o worker. Logs registram apenas template, jobId e domínio do destinatário.
import {
  emailJobSchema,
  JOB_NAMES,
  type EmailJobData,
  type EmailVariables,
} from '@mini-saas/shared';

import { getContext } from '../../base/context/tenant-context.js';
import { config } from '../../core/config.js';
import { logger } from '../../core/logger.js';
import { getQueue } from '../../core/queues.js';

type EmailTemplateName = EmailJobData['template'];

const ENQUEUE_TIMEOUT_MS = 5_000;

/** Domínio do destinatário: única parte do email que pode aparecer em logs. */
export const recipientDomain = (email: string): string => email.split('@')[1] ?? '';

/** Link absoluto do frontend (APP_URL) usado nos emails, ex.: appLink('/convite', { token }). */
export function appLink(path: string, params?: Record<string, string>): string {
  const url = new URL(path, config.APP_URL);
  for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value);
  return url.toString();
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout ao enfileirar')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const emailService = {
  /**
   * Enfileira um email. `idempotencyKey` identifica o envio (jobId `email-{key}`): repetir a
   * chamada com a mesma chave não duplica o email. Falha ao enfileirar não interrompe o fluxo de
   * negócio (o email é um efeito colateral): é registrada e o retorno é `false`.
   */
  async enqueue<T extends EmailTemplateName>(
    template: T,
    to: string,
    variables: EmailVariables<T>,
    idempotencyKey: string,
  ): Promise<boolean> {
    const ctx = getContext();
    const domain = recipientDomain(to);
    try {
      const data: EmailJobData = emailJobSchema.parse({
        template,
        to,
        variables,
        idempotencyKey,
        requestId: ctx?.requestId ?? 'system',
        ...(ctx?.tenantId && { tenantId: ctx.tenantId }),
        ...(ctx?.userId && { userId: ctx.userId }),
      });
      const job = await withTimeout(
        getQueue('email').add(JOB_NAMES.emailSend, data, { jobId: `email-${idempotencyKey}` }),
        ENQUEUE_TIMEOUT_MS,
      );
      logger.info({ template, jobId: job.id, domain }, 'email enfileirado');
      return true;
    } catch (err) {
      logger.error({ err, template, domain }, 'falha ao enfileirar email');
      return false;
    }
  },
};
