// §19 — alerta de segurança após troca ou redefinição de senha.
import { formatDateTime, renderEmail, type RenderedEmail } from '../layout.js';

import type { EmailVariables } from '@mini-saas/shared';

export function passwordChangedEmail(vars: EmailVariables<'password-changed'>): RenderedEmail {
  return renderEmail({
    subject: 'Sua senha do Mini SaaS foi alterada',
    preheader: 'Alerta de segurança: a senha da sua conta foi alterada.',
    heading: `Olá, ${vars.name}! Sua senha foi alterada.`,
    paragraphs: [
      `A senha da sua conta foi alterada em ${formatDateTime(vars.changedAt)}. Por segurança, as outras sessões abertas foram encerradas.`,
      'Se foi você, nenhuma ação é necessária.',
    ],
    action: { label: 'Não fui eu: redefinir senha', url: vars.forgotPasswordUrl },
    notes: ['Se você não reconhece esta alteração, redefina sua senha imediatamente.'],
  });
}
