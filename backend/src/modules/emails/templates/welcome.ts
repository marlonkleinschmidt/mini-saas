// §19 — boas-vindas após o registro da empresa.
import { renderEmail, type RenderedEmail } from '../layout.js';

import type { EmailVariables } from '@mini-saas/shared';

export function welcomeEmail(vars: EmailVariables<'welcome'>): RenderedEmail {
  return renderEmail({
    subject: `Boas-vindas ao Mini SaaS, ${vars.name}!`,
    preheader: `A conta da empresa ${vars.companyName} está pronta.`,
    heading: `Olá, ${vars.name}! A conta da ${vars.companyName} está pronta.`,
    paragraphs: [
      'Você já pode cadastrar os produtos do seu catálogo, convidar sua equipe e usar o assistente de IA para responder dúvidas sobre os produtos.',
      'Comece cadastrando os primeiros produtos — ou importe uma planilha CSV de uma vez.',
    ],
    action: { label: 'Ir para os produtos', url: vars.productsUrl },
  });
}
