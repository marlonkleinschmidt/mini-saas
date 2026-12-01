// §24.2 — cria (ou redefine a senha de) um superadmin: usuário sem tenant (`tenantId: null`,
// `role: null`, `platformRole: 'superadmin'`). Script de plataforma (§10.3).
// Uso: create-superadmin --email ops@exemplo.com --name "Operação" [--password-stdin]
// Sem --password-stdin a senha é lida do terminal sem eco (digitada duas vezes).
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

import { emailSchema, passwordSchema, personNameSchema } from '@mini-saas/shared';

import { runAsPlatform } from '../base/context/tenant-context.js';
import { logger } from '../core/logger.js';
import { connectMongo, disconnectMongo } from '../core/mongo.js';
import { closeRedis } from '../core/redis.js';
import { RefreshTokenModel } from '../modules/auth/refresh-token.model.js';
import { hashPassword } from '../modules/auth/service.js';
import { invalidateUserSession } from '../modules/auth/session-state.js';
import { UserModel } from '../modules/users/model.js';

import type { z } from 'zod';

class UsageError extends Error {}

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new UsageError(`${label}: ${result.error.issues.map((i) => i.message).join(' ')}`);
  }
  return result.data;
}

/** Lê uma linha do terminal sem eco (modo raw). */
function readHidden(prompt: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new UsageError('Sem terminal interativo: use --password-stdin.');
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0003') return finish(new UsageError('Operação cancelada.'));
        value = char === '\u007f' || char === '\b' ? value.slice(0, -1) : value + char;
      }
    };
    stdin.on('data', onData);
  });
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks)
    .toString('utf8')
    .replace(/\r?\n$/, '');
}

async function confirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^s(im)?$/i.test((await rl.question(question)).trim());
  } finally {
    rl.close();
  }
}

async function readPassword(fromStdin: boolean): Promise<string> {
  if (fromStdin) return parse(passwordSchema, await readStdin(), 'Senha');
  const password = parse(passwordSchema, await readHidden('Senha: '), 'Senha');
  if ((await readHidden('Confirme a senha: ')) !== password) {
    throw new UsageError('As senhas não conferem.');
  }
  return password;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      'password-stdin': { type: 'boolean', default: false },
    },
    strict: true,
  });
  const email = parse(emailSchema, values.email, 'Email (--email)');
  const name = parse(personNameSchema, values.name, 'Nome (--name)');

  await connectMongo();
  try {
    // Busca global por email: script de plataforma (§10.3).
    const existing = await UserModel.findOne({ email })
      .select('platformRole')
      .setOptions({ platform: true });
    if (existing && existing.platformRole !== 'superadmin') {
      throw new UsageError('Este email já pertence a um usuário de empresa.');
    }
    if (
      existing &&
      !(await confirm('Já existe um superadmin com este email. Redefinir a senha? (s/N) '))
    ) {
      logger.info('nada alterado');
      return;
    }

    const passwordHash = await hashPassword(await readPassword(values['password-stdin']));

    if (existing) {
      // Nova senha: invalida as sessões existentes (§11.4).
      await UserModel.updateOne(
        { _id: existing._id },
        { $set: { passwordHash, status: 'active' }, $inc: { tokenVersion: 1 } },
      ).setOptions({ platform: true });
      await RefreshTokenModel.updateMany(
        { userId: existing._id, revokedAt: null },
        { revokedAt: new Date() },
      );
      await invalidateUserSession(existing._id.toString());
      logger.info({ email }, 'senha do superadmin redefinida');
      return;
    }

    await runAsPlatform(() =>
      UserModel.create({
        tenantId: null,
        email,
        name,
        passwordHash,
        role: null,
        platformRole: 'superadmin',
        status: 'active',
      }),
    );
    logger.info({ email }, 'superadmin criado');
  } finally {
    await closeRedis();
    await disconnectMongo();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    if (err instanceof UsageError || err instanceof TypeError) {
      // TypeError: argumento desconhecido no parseArgs.
      console.error(err.message);
    } else {
      logger.fatal({ err }, 'falha ao criar o superadmin');
    }
    process.exit(1);
  });
