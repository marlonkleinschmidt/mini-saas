// §18.1 — armazenamento local em MEDIA_ROOT (volume montado só na api e no worker). Estrutura
// `{tenantId}/{yyyy}/{mm}/{uuid}.{ext}` + `tmp/` para uploads em andamento (mesmo filesystem: o
// `rename` é atômico). Diretórios 750, arquivos 640. Nada aqui é servido estaticamente.
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

import { config } from '../../core/config.js';

import { STORAGE_KEY_PATTERN } from './model.js';

const DIR_MODE = 0o750;
const FILE_MODE = 0o640;

export const mediaRoot = path.resolve(config.MEDIA_ROOT);
export const mediaTmpDir = path.join(mediaRoot, 'tmp');

/** Diretório de uploads temporários (criado sob demanda). */
export async function ensureTmpDir(): Promise<string> {
  await mkdir(mediaTmpDir, { recursive: true, mode: DIR_MODE });
  return mediaTmpDir;
}

/** Chave nova e imprevisível; nunca derivada do nome enviado pelo cliente. */
export function createStorageKey(tenantId: string, extension: string, now = new Date()): string {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${tenantId}/${year}/${month}/${randomUUID()}.${extension}`;
}

/** Caminho absoluto de uma chave válida (a regex impede `..` e caminhos absolutos). */
export function resolveStorageKey(storageKey: string): string {
  if (!STORAGE_KEY_PATTERN.test(storageKey)) throw new Error('storageKey inválida');
  return path.join(mediaRoot, ...storageKey.split('/'));
}

/** Move o upload temporário para o destino final (rename atômico) com permissão 640. */
export async function moveIntoStorage(tmpPath: string, storageKey: string): Promise<void> {
  const target = resolveStorageKey(storageKey);
  await mkdir(path.dirname(target), { recursive: true, mode: DIR_MODE });
  await rename(tmpPath, target);
  await chmod(target, FILE_MODE);
}

/** Remove um arquivo; ausente não é erro. */
export async function removeFile(filePath: string): Promise<void> {
  await rm(filePath, { force: true });
}

/** sha256 (hex) calculado em stream. */
export async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
}
