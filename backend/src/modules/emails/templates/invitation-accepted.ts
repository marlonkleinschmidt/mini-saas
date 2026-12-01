// §19 — aviso para quem convidou: o convite foi aceito.
import { renderEmail, type RenderedEmail } from '../layout.js';

import type { EmailVariables } from '@mini-saas/shared';

export function invitationAcceptedEmail(
  vars: EmailVariables<'invitation-accepted'>,
): RenderedEmail {
  return renderEmail({
    subject: `${vars.memberName} entrou na equipe da ${vars.companyName}`,
    preheader: `${vars.memberName} aceitou o seu convite.`,
    heading: `Olá, ${vars.inviterName}! Seu convite foi aceito.`,
    paragraphs: [
      `${vars.memberName} (${vars.memberEmail}) aceitou o convite e agora faz parte da equipe da ${vars.companyName}.`,
    ],
    action: { label: 'Ver equipe', url: vars.teamUrl },
  });
}
