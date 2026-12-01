// Prepara o ambiente de desenvolvimento (PRD §9.4, §26.9):
//  - copia .env.example → .env (sem segredos);
//  - gera ./secrets/<NOME> com valores aleatórios, nos mesmos nomes dos Docker Secrets de produção.
// Idempotente: não sobrescreve o que já existe. Use --force para regenerar tudo.
// Uso: npm run dev:setup [-- --force]
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

const hex = (bytes) => () => randomBytes(bytes).toString('hex');
const base64 = (bytes) => () => randomBytes(bytes).toString('base64');
const empty = () => '';

// Mesmos formatos da §27.9: hex para senhas usadas em URIs, base64 para assinaturas e keyFile.
const secrets = {
  MONGO_ROOT_PASSWORD: hex(32),
  MONGO_APP_PASSWORD: hex(32),
  REDIS_QUEUE_PASSWORD: hex(32),
  REDIS_CACHE_PASSWORD: hex(32),
  MONGO_KEYFILE: base64(756),
  JWT_ACCESS_SECRET: base64(64),
  JWT_REFRESH_SECRET: base64(64),
  CSRF_SECRET: base64(64),
  MEDIA_SIGNING_SECRET: base64(64),
  // Credenciais externas: preencha manualmente quando necessário.
  OPENAI_API_KEY: empty,
  SMTP_PASSWORD: empty, // Mailpit não exige senha.
};

const envFile = join(root, '.env');
if (force || !existsSync(envFile)) {
  copyFileSync(join(root, '.env.example'), envFile);
  console.log('✔ .env criado a partir de .env.example');
} else {
  console.log('• .env já existe (mantido)');
}

const secretsDir = join(root, 'secrets');
mkdirSync(secretsDir, { recursive: true, mode: 0o700 });

for (const [name, generate] of Object.entries(secrets)) {
  const file = join(secretsDir, name);
  if (!force && existsSync(file)) {
    console.log(`• secrets/${name} já existe (mantido)`);
    continue;
  }
  writeFileSync(file, generate(), { mode: 0o600 });
  console.log(`✔ secrets/${name} gerado`);
}

console.log('\nPreencha secrets/OPENAI_API_KEY com sua chave para usar o chat com IA.');
console.log('Próximo passo: npm run dev');
