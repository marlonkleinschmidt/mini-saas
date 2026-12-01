// §19 — convite para entrar na equipe (criado ou reenviado). O link expira em 7 dias.
import { formatDateTime, renderEmail, type RenderedEmail } from '../layout.js';

import { roleLabel } from './role-labels.js';

import type { EmailVariables } from '@mini-saas/shared';

export function invitationEmail(vars: EmailVariables<'invitation'>): RenderedEmail {
  return renderEmail({
    subject: `${vars.inviterName} convidou você para a equipe da ${vars.companyName}`,
    preheader: `Aceite o convite para entrar como ${roleLabel(vars.role)}.`,
    heading: `Você foi convidado(a) para a equipe da ${vars.companyName}`,
    paragraphs: [
      `${vars.inviterName} convidou você para entrar no Mini SaaS da ${vars.companyName} com o papel de ${roleLabel(vars.role)}.`,
      'Para aceitar, defina seu nome e uma senha no link abaixo.',
    ],
    action: { label: 'Aceitar convite', url: vars.acceptUrl },
    notes: [
      `O convite expira em 7 dias (${formatDateTime(vars.expiresAt)}) e só pode ser usado uma vez.`,
      'Se você não esperava este convite, ignore este email.',
    ],
  });
}
