/** Escapa texto do usuário para uso literal em `$regex` (montado no servidor, nunca vindo do cliente). */
export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
