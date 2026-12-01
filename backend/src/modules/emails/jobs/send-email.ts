// §15.3 / §19 — processador `email.send` (fila `email`, só no worker). Renderiza o template e envia
// pelo transporte SMTP. Idempotência: o marcador `sent:{idempotencyKey}` (TTL 7 dias) é gravado
// após o envio; reexecuções do mesmo job não reenviam.
import { emailJobSchema } from '@mini-saas/shared';
import { UnrecoverableError } from 'bullmq';

import { createProcessor } from '../../../base/jobs/create-processor.js';
import { logger } from '../../../core/logger.js';
import { recipientDomain } from '../service.js';
import { renderTemplate } from '../templates/index.js';
import { emailSender, getTransport } from '../transport.js';

const SENT_MARKER_TTL_SECONDS = 7 * 24 * 3600;

/** Rejeição permanente do servidor SMTP (5xx, ex.: caixa inexistente): não adianta repetir. */
const isPermanentSmtpError = (err: unknown): boolean => {
  const code = (err as { responseCode?: unknown } | null)?.responseCode;
  return typeof code === 'number' && code >= 500 && code < 600;
};

export const sendEmailProcessor = createProcessor(
  emailJobSchema,
  async (data, job) => {
    const { subject, html, text } = renderTemplate(data);
    const log = { template: data.template, jobId: job.id, domain: recipientDomain(data.to) };
    try {
      await getTransport().sendMail({ from: emailSender(), to: data.to, subject, html, text });
    } catch (err) {
      if (isPermanentSmtpError(err)) {
        logger.error({ ...log, err }, 'email rejeitado pelo servidor SMTP');
        throw new UnrecoverableError('Email rejeitado pelo servidor SMTP.');
      }
      throw err;
    }
    logger.info(log, 'email enviado');
  },
  {
    scope: 'any',
    doneMarker: {
      key: (data) => `sent:${data.idempotencyKey}`,
      ttlSeconds: SENT_MARKER_TTL_SECONDS,
    },
  },
);
