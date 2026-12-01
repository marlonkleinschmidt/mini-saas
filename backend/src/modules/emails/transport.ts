// §19 — transporte SMTP (Nodemailer), um por processo do worker (pool, até 3 conexões). A api nunca
// importa este arquivo: ela só enfileira (`emailService.enqueue`).
import nodemailer, { type Transporter } from 'nodemailer';

import { config, requireConfig } from '../../core/config.js';

let transport: Transporter | undefined;

export function getTransport(): Transporter {
  transport ??= nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    host: requireConfig('SMTP_HOST'),
    port: config.SMTP_PORT,
    // false = STARTTLS quando o servidor oferecer (porta 587); true = TLS direto (porta 465).
    secure: config.SMTP_SECURE,
    ...(config.SMTP_USER && {
      auth: { user: config.SMTP_USER, pass: requireConfig('SMTP_PASSWORD') },
    }),
  });
  return transport;
}

export const emailSender = (): string => requireConfig('SMTP_FROM');

export function closeTransport(): void {
  transport?.close();
  transport = undefined;
}
