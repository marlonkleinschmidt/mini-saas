/** Destino pós-login vindo de `?next=`: só caminhos internos (evita redirecionamento aberto). */
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

/**
 * Páginas servidas pela api, fora do React Router (Bull Board em `/admin/queues`, §15.7): voltar
 * para elas exige carregar a página inteira, não navegar dentro do SPA.
 */
export const isServerPath = (path: string): boolean =>
  path === '/admin/queues' || path.startsWith('/admin/queues/');
