/** Destino pós-login vindo de `?next=`: só caminhos internos (evita redirecionamento aberto). */
export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
