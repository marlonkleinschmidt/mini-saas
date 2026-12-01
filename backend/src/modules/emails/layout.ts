// §19 — layout base dos emails: HTML responsivo em tabelas com CSS inline e versão texto.
// Cores = tokens do design system convertidos de oklch para hex (clientes de email não suportam
// oklch): night-950/900/800 nas superfícies, brand-500 no botão, brand-300 nos links, brand-200 na
// marca e branco com as opacidades do DS (75% e 50%) já compostas sobre night-900.
const COLORS = {
  background: '#080d0d', // --color-night-950
  surface: '#0c1312', // --color-night-900
  border: '#121f1d', // --color-night-800
  primary: '#007f75', // --color-brand-500
  link: '#00b8a6', // --color-brand-300
  brand: '#8fe4d5', // --color-brand-200
  heading: '#ffffff', // --color-white
  text: '#c2c4c3', // white/75 sobre night-900
  muted: '#868a89', // white/50 sobre night-900
} as const;

const FONT =
  "'Inter Variable', Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
const APP_NAME = 'Mini SaaS';

export interface EmailContent {
  subject: string;
  /** Resumo exibido pelos clientes de email ao lado do assunto. */
  preheader: string;
  heading: string;
  /** Texto puro: o layout escapa tudo. */
  paragraphs: string[];
  action?: { label: string; url: string };
  /** Observações em texto menor, após o botão. */
  notes?: string[];
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);

const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'long',
  timeStyle: 'short',
});

/** Data ISO (UTC) exibida em America/Sao_Paulo (RNF-12). */
export const formatDateTime = (iso: string): string => dateTimeFormat.format(new Date(iso));

const paragraph = (value: string, color: string, size: number) =>
  `<p style="margin:0 0 16px;font-family:${FONT};font-size:${size}px;line-height:1.625;color:${color};">${escapeHtml(value)}</p>`;

function renderButton({ label, url }: NonNullable<EmailContent['action']>): string {
  const href = escapeHtml(url);
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
  <tr>
    <td style="border-radius:12px;background:${COLORS.primary};">
      <a href="${href}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;font-weight:600;color:${COLORS.heading};text-decoration:none;border-radius:12px;">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>
${paragraph('Se o botão não funcionar, copie e cole este endereço no navegador:', COLORS.muted, 14)}
<p style="margin:0 0 24px;font-family:${FONT};font-size:14px;line-height:1.375;word-break:break-all;"><a href="${href}" target="_blank" rel="noopener" style="color:${COLORS.link};">${href}</a></p>`;
}

function renderHtml(content: EmailContent): string {
  const body = [
    `<h1 style="margin:0 0 16px;font-family:${FONT};font-size:18px;line-height:1.375;font-weight:700;color:${COLORS.heading};">${escapeHtml(content.heading)}</h1>`,
    ...content.paragraphs.map((value) => paragraph(value, COLORS.text, 16)),
    content.action ? renderButton(content.action) : '',
    ...(content.notes ?? []).map((value) => paragraph(value, COLORS.muted, 14)),
  ].join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLORS.background};">
  <tr>
    <td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
        <tr>
          <td style="padding:0 8px 16px;font-family:${FONT};font-size:14px;font-weight:700;color:${COLORS.brand};">${APP_NAME}</td>
        </tr>
        <tr>
          <td style="background:${COLORS.surface};border:1px solid ${COLORS.border};border-radius:16px;padding:32px 24px;">
${body}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 8px 0;font-family:${FONT};font-size:12px;line-height:1.625;color:${COLORS.muted};">Você recebeu este email porque há uma conta ou um convite associado a este endereço no ${APP_NAME}. Esta é uma mensagem automática; não responda.</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function renderText(content: EmailContent): string {
  const parts = [content.heading, ...content.paragraphs];
  if (content.action) parts.push(`${content.action.label}: ${content.action.url}`);
  parts.push(...(content.notes ?? []), `— ${APP_NAME} (mensagem automática; não responda)`);
  return `${parts.join('\n\n')}\n`;
}

export function renderEmail(content: EmailContent): RenderedEmail {
  return { subject: content.subject, html: renderHtml(content), text: renderText(content) };
}
