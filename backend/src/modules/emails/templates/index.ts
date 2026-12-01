// §19 — registro dos templates: funções puras `variáveis → { subject, html, text }`.
import { invitationAcceptedEmail } from './invitation-accepted.js';
import { invitationEmail } from './invitation.js';
import { passwordChangedEmail } from './password-changed.js';
import { passwordResetEmail } from './password-reset.js';
import { welcomeEmail } from './welcome.js';

import type { RenderedEmail } from '../layout.js';
import type { EmailJobData } from '@mini-saas/shared';

export function renderTemplate(job: EmailJobData): RenderedEmail {
  switch (job.template) {
    case 'welcome':
      return welcomeEmail(job.variables);
    case 'invitation':
      return invitationEmail(job.variables);
    case 'password-reset':
      return passwordResetEmail(job.variables);
    case 'password-changed':
      return passwordChangedEmail(job.variables);
    case 'invitation-accepted':
      return invitationAcceptedEmail(job.variables);
  }
}
