// §19 — link de redefinição de senha (uso único, expira em 1 hora).
import { renderEmail, type RenderedEmail } from '../layout.js';

import type { EmailVariables } from '@mini-saas/shared';

export function passwordResetEmail(vars: EmailVariables<'password-reset'>): RenderedEmail {
  return renderEmail({
    subject: 'Redefinição de senha do Mini SaaS',
    preheader: 'Use o link para criar uma nova senha. Ele expira em 1 hora.',
    heading: `Olá, ${vars.name}! Vamos redefinir sua senha.`,
    paragraphs: [
      'Recebemos um pedido para redefinir a senha da sua conta. Clique no botão abaixo para criar uma nova senha.',
    ],
    action: { label: 'Redefinir senha', url: vars.resetUrl },
    notes: [
      'O link expira em 1 hora e só pode ser usado uma vez. Ao redefinir, todas as sessões abertas são encerradas.',
      'Se você não pediu a redefinição, ignore este email: sua senha atual continua valendo.',
    ],
  });
}
