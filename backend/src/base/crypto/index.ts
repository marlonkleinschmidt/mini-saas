// Primitivas de token (§11.2, §11.4, §11.5, §18.3). Tokens enviados ao cliente são aleatórios;
// no banco fica apenas o sha256. Comparações de assinatura em tempo constante.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Token aleatório em base64url (32 bytes → 43 caracteres). */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/** sha256 em hex — forma persistida de refresh tokens e tokens de uso único. */
export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** HMAC-SHA256 em base64url. */
export const hmacSign = (secret: string, value: string): string =>
  createHmac('sha256', secret).update(value).digest('base64url');

/** Confere a assinatura de `value` sem vazar tempo de comparação. */
export function hmacVerify(secret: string, value: string, signature: string): boolean {
  return safeEqual(hmacSign(secret, value), signature);
}

/** Igualdade de strings em tempo constante (tamanhos diferentes → false). */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
