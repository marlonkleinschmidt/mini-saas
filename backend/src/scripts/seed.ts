// §24.1 / RF-30 — ambiente de demonstração reprodutível (faker pt_BR, seed 42): 3 empresas ativas
// (mais via --tenants) e uma suspensa, equipe com todos os papéis, convites, produtos, conversas,
// tarefas e notificações com datas nos últimos 180 dias. Cada tenant é semeado dentro de
// `runWithContext({ tenantId })`: o plugin de tenant continua ativo.
// Uso: seed [--reset] [--tenants=3] [--products=20] [--force]
//   --reset     apaga os dados de domínio (empresas, equipe, catálogo, chat, tarefas...) antes;
//               superadmins são mantidos.
//   --tenants   número de empresas ativas (1–20; padrão 3).
//   --products  produtos por empresa ativa (1–200; padrão 15–25 aleatório).
//   --force     obrigatório com NODE_ENV=production (com confirmação digitada).
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

import { fakerPT_BR as faker } from '@faker-js/faker';
import mongoose, { Types } from 'mongoose';

import { runAsPlatform, runWithContext } from '../base/context/tenant-context.js';
import { randomToken, sha256 } from '../base/crypto/index.js';
import { config, isProduction } from '../core/config.js';
import { logger } from '../core/logger.js';
import { connectMongo, disconnectMongo } from '../core/mongo.js';
import { closeRedis } from '../core/redis.js';
import { PasswordResetTokenModel } from '../modules/auth/password-reset-token.model.js';
import { RefreshTokenModel } from '../modules/auth/refresh-token.model.js';
import { hashPassword } from '../modules/auth/service.js';
import { ConversationModel } from '../modules/chat/conversation.model.js';
import { ChatMessageModel, type ToolCallRecord } from '../modules/chat/message.model.js';
import { InvitationModel } from '../modules/invitations/model.js';
import { MediaFileModel } from '../modules/media/model.js';
import { mediaRoot } from '../modules/media/storage.js';
import { NotificationModel } from '../modules/notifications/model.js';
import { normalizeCategory, ProductModel } from '../modules/products/model.js';
import { TASK_LABELS } from '../modules/tasks/labels.js';
import { BackgroundTaskModel } from '../modules/tasks/model.js';
import { TenantModel } from '../modules/tenants/model.js';
import { UserModel } from '../modules/users/model.js';

import {
  DEMO_COMPANIES,
  DEMO_PASSWORD,
  DEMO_SUPERADMIN,
  EXTRA_SEGMENTS,
  SUSPENDED_COMPANY,
  type DemoCompany,
  type SegmentCatalog,
} from './seed-data.js';

import type {
  ImportStatsDTO,
  QueueName,
  TaskType,
  TenantRole,
  UserStatus,
} from '@mini-saas/shared';

class UsageError extends Error {}

const DAY = 24 * 3600_000;
const now = new Date();
const daysAgo = (days: number) => new Date(now.getTime() - days * DAY);
const addMs = (date: Date, ms: number) => new Date(date.getTime() + ms);
const between = (from: Date, to: Date) =>
  from >= to ? new Date(to) : faker.date.between({ from, to });
const int = (min: number, max: number) => faker.number.int({ min, max });

const brlFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl = (cents: number) => brlFormatter.format(cents / 100).replace(/\u00a0/g, ' ');

// Datas definidas pelo seed: `insertMany` só preenche `createdAt`/`updatedAt` ausentes; no
// `create` (save) os timestamps automáticos são desligados.
// ---------------------------------------------------------------------------------------------
// Argumentos e salvaguardas
// ---------------------------------------------------------------------------------------------

interface SeedOptions {
  reset: boolean;
  tenants: number;
  /** `null`: 15–25 aleatório por empresa. */
  products: number | null;
}

function parseCount(value: string | undefined, flag: string, min: number, max: number) {
  if (value === undefined) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new UsageError(`${flag} deve ser um inteiro entre ${min} e ${max}.`);
  }
  return parsed;
}

function parseOptions(): SeedOptions & { force: boolean } {
  const { values } = parseArgs({
    options: {
      reset: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      tenants: { type: 'string' },
      products: { type: 'string' },
    },
    strict: true,
  });
  return {
    reset: values.reset,
    force: values.force,
    tenants: parseCount(values.tenants, '--tenants', 1, 20) ?? DEMO_COMPANIES.length,
    products: parseCount(values.products, '--products', 1, 200),
  };
}

/** Produção: só com --force e a palavra CONFIRMAR digitada no terminal. */
async function assertAllowed(force: boolean): Promise<void> {
  if (!isProduction) return;
  if (!force) throw new UsageError('Seed bloqueado em produção. Use --force para continuar.');
  if (!process.stdin.isTTY) throw new UsageError('Confirmação exige um terminal interativo.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      'ATENÇÃO: NODE_ENV=production. Dados de demonstração serão gravados neste banco.\n' +
        'Digite CONFIRMAR para continuar: ',
    );
    if (answer.trim() !== 'CONFIRMAR') throw new UsageError('Operação cancelada.');
  } finally {
    rl.close();
  }
}

// ---------------------------------------------------------------------------------------------
// Reset
// ---------------------------------------------------------------------------------------------

/** Apaga os dados de domínio e as sessões de usuários de empresa; superadmins são mantidos. */
async function resetData(): Promise<void> {
  // Limpeza de todas as empresas: operação de plataforma de script (§10.3).
  await runAsPlatform(async () => {
    const tenants = await TenantModel.find().select('_id').lean();
    await Promise.all([
      ProductModel.deleteMany({}),
      MediaFileModel.deleteMany({}),
      InvitationModel.deleteMany({}),
      ConversationModel.deleteMany({}),
      ChatMessageModel.deleteMany({}),
      NotificationModel.deleteMany({}),
      BackgroundTaskModel.deleteMany({}),
      PasswordResetTokenModel.deleteMany({}),
      RefreshTokenModel.deleteMany({ tenantId: mongoose.trusted({ $ne: null }) }),
      UserModel.deleteMany({ platformRole: null }),
      TenantModel.deleteMany({}),
    ]);
    // Threads do LangGraph (coleções de terceiros, sem model Mongoose — §12.12).
    const db = mongoose.connection.db;
    if (db) {
      await Promise.all(
        ['checkpoints', 'checkpoint_writes'].map((name) => db.collection(name).deleteMany({})),
      );
    }
    // Arquivos de media ficam em MEDIA_ROOT/{tenantId}/... (§18.1).
    await Promise.all(
      tenants.map(({ _id }) =>
        rm(path.join(mediaRoot, _id.toString()), { recursive: true, force: true }),
      ),
    );
    logger.info({ tenants: tenants.length }, 'dados de demonstração anteriores removidos');
  });
}

// ---------------------------------------------------------------------------------------------
// Geração por empresa
// ---------------------------------------------------------------------------------------------

interface SeedUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  role: TenantRole;
  status: UserStatus;
  createdAt: Date;
}

interface SeedProduct {
  _id: Types.ObjectId;
  name: string;
  category: string;
  priceCents: number;
  stock: number | null;
  status: 'active' | 'archived';
}

interface Credential {
  empresa: string;
  papel: string;
  email: string;
  status: string;
}

const ROLE_LABELS: Record<TenantRole | 'superadmin', string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  member: 'Membro',
  superadmin: 'Superadmin',
};

function buildTeam(company: DemoCompany, tenantCreatedAt: Date): SeedUser[] {
  const roster: { local: string; role: TenantRole; status: UserStatus }[] =
    company.status === 'suspended'
      ? [
          { local: 'owner', role: 'owner', status: 'active' },
          { local: 'member1', role: 'member', status: 'active' },
        ]
      : [
          { local: 'owner', role: 'owner', status: 'active' },
          { local: 'admin', role: 'admin', status: 'active' },
          { local: 'member1', role: 'member', status: 'active' },
          { local: 'member2', role: 'member', status: 'active' },
          { local: 'member3', role: 'member', status: 'disabled' },
        ];
  return roster.map(({ local, role, status }, index) => ({
    _id: new Types.ObjectId(),
    name: faker.person.fullName(),
    email: `${local}@${company.domain}`,
    role,
    status,
    // O owner cria a empresa; o restante entra nas semanas seguintes.
    createdAt:
      index === 0 ? tenantCreatedAt : between(tenantCreatedAt, addMs(tenantCreatedAt, 30 * DAY)),
  }));
}

function buildProducts(
  segment: SegmentCatalog,
  count: number,
  authors: SeedUser[],
  tenantCreatedAt: Date,
) {
  const pool = faker.helpers.shuffle(
    Object.entries(segment.categories).flatMap(([category, items]) =>
      items.map((item) => ({ category, item })),
    ),
  );
  const docs = Array.from({ length: count }, (_, index) => {
    const { category, item } = pool[index % pool.length]!;
    const round = Math.floor(index / pool.length);
    const variant =
      round === 0
        ? ''
        : ` ${segment.variants[(round - 1) % segment.variants.length]}${
            round > segment.variants.length ? ` ${round}` : ''
          }`;
    const sku = `${segment.skuPrefix}-${String(index + 1).padStart(4, '0')}`;
    const roll = faker.number.float({ min: 0, max: 1 });
    const author = faker.helpers.arrayElement(authors);
    const createdAt = between(tenantCreatedAt, daysAgo(1));
    const edited = faker.datatype.boolean();
    return {
      _id: new Types.ObjectId(),
      name: `${item.name}${variant}`,
      description: faker.helpers.arrayElements(segment.descriptions, { min: 1, max: 3 }).join(' '),
      // Preços "cheios" no padrão do varejo: R$ 1.299,90.
      priceCents: int(item.minPrice, item.maxPrice) * 100 + 90,
      currency: 'BRL' as const,
      category,
      categoryNormalized: normalizeCategory(category),
      sku,
      // ~15% zerados, ~10% sem controle de estoque.
      stock: roll < 0.15 ? 0 : roll < 0.25 ? null : int(1, 150),
      status:
        faker.number.float({ min: 0, max: 1 }) < 0.1 ? ('archived' as const) : ('active' as const),
      imageUrl: `https://picsum.photos/seed/${sku}/600/400`,
      imageFileId: null,
      createdBy: author._id,
      updatedBy: edited ? faker.helpers.arrayElement(authors)._id : author._id,
      createdAt,
      updatedAt: edited ? between(createdAt, now) : createdAt,
    };
  });
  return docs;
}

function buildInvitations(company: DemoCompany, owner: SeedUser) {
  const invitation = (
    local: string,
    role: 'admin' | 'member',
    createdAt: Date,
    expired = false,
  ) => ({
    email: `${local}@${company.domain}`,
    role,
    tokenHash: sha256(randomToken()),
    status: expired ? ('expired' as const) : ('pending' as const),
    expiresAt: addMs(createdAt, 7 * DAY),
    invitedBy: owner._id,
    acceptedAt: null,
    acceptedUserId: null,
    createdAt,
    updatedAt: expired ? addMs(createdAt, 7 * DAY + 3600_000) : createdAt,
  });
  return [
    invitation('convite.admin', 'admin', between(daysAgo(3), daysAgo(0.1))),
    invitation('convite.membro', 'member', between(daysAgo(5), daysAgo(1))),
    invitation('convite.expirado', 'member', between(daysAgo(40), daysAgo(20)), true),
  ];
}

// --- Conversas -------------------------------------------------------------------------------

interface Exchange {
  question: string;
  answer: string;
  refs: SeedProduct[];
  toolCalls: ToolCallRecord[];
}

const tool = (name: string, args: Record<string, unknown>, resultCount: number) => ({
  name,
  args,
  resultCount,
  durationMs: int(25, 180),
});

const productLine = (p: SeedProduct) => `- **${p.name}** — ${brl(p.priceCents)}`;

function stockSentence(p: SeedProduct): string {
  if (p.stock === null) return ' Ele está disponível para venda.';
  if (p.stock === 0) return ' No momento ele está com o estoque zerado.';
  return ` Temos ${p.stock} ${p.stock === 1 ? 'unidade' : 'unidades'} em estoque.`;
}

type ExchangeBuilder = (products: SeedProduct[]) => Exchange;

const EXCHANGES: ExchangeBuilder[] = [
  (products) => {
    const p = faker.helpers.arrayElement(products);
    return {
      question: `Quanto custa o ${p.name}?`,
      answer: `O **${p.name}** custa **${brl(p.priceCents)}**.${stockSentence(p)}`,
      refs: [p],
      toolCalls: [tool('search_products', { query: p.name, limit: 5 }, 1)],
    };
  },
  (products) => {
    const category = faker.helpers.arrayElement(products).category;
    const items = products
      .filter((p) => p.category === category)
      .sort((a, b) => a.priceCents - b.priceCents);
    const top = items.slice(0, 4);
    return {
      question: `Quais produtos vocês têm na categoria ${category}?`,
      answer: `Na categoria **${category}** temos ${items.length} ${
        items.length === 1 ? 'produto' : 'produtos'
      } disponíveis. Alguns destaques, do menor para o maior preço:\n\n${top
        .map(productLine)
        .join('\n')}\n\nQuer que eu detalhe algum deles?`,
      refs: top,
      toolCalls: [tool('search_products', { category, sort: 'price_asc', limit: 5 }, top.length)],
    };
  },
  (products) => {
    const p = [...products].sort((a, b) => a.priceCents - b.priceCents)[0]!;
    return {
      question: 'Qual o produto mais barato do catálogo?',
      answer: `O produto mais barato no momento é o **${p.name}** (${p.category}), por **${brl(
        p.priceCents,
      )}**.`,
      refs: [p],
      toolCalls: [tool('search_products', { sort: 'price_asc', limit: 1 }, 1)],
    };
  },
  (products) => {
    const p = [...products].sort((a, b) => b.priceCents - a.priceCents)[0]!;
    return {
      question: 'Qual o produto mais caro?',
      answer: `O produto mais caro do catálogo é o **${p.name}**, da categoria ${p.category}, por **${brl(
        p.priceCents,
      )}**.${stockSentence(p)}`,
      refs: [p],
      toolCalls: [tool('search_products', { sort: 'price_desc', limit: 1 }, 1)],
    };
  },
  (products) => {
    const counts = new Map<string, number>();
    for (const p of products) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    const lines = [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
      .map(([category, total]) => `- **${category}** (${total})`);
    return {
      question: 'Quais categorias vocês têm?',
      answer: `Trabalhamos com ${counts.size} categorias:\n\n${lines.join(
        '\n',
      )}\n\nPosso listar os produtos de alguma delas.`,
      refs: [],
      toolCalls: [tool('list_categories', {}, counts.size)],
    };
  },
  (products) => {
    const cheap = products
      .filter((p) => p.priceCents < 10_000)
      .sort((a, b) => a.priceCents - b.priceCents)
      .slice(0, 4);
    return {
      question: 'Quais produtos custam menos de R$ 100?',
      answer:
        cheap.length === 0
          ? 'Não encontrei produtos abaixo de R$ 100,00 no catálogo. Quer que eu procure em outra faixa de preço?'
          : `Encontrei estas opções abaixo de R$ 100,00:\n\n${cheap.map(productLine).join('\n')}`,
      refs: cheap,
      toolCalls: [
        tool('search_products', { maxPrice: 100, sort: 'price_asc', limit: 5 }, cheap.length),
      ],
    };
  },
  (products) => {
    const p = faker.helpers.arrayElement(products);
    return {
      question: `O ${p.name} está disponível?`,
      answer: `Sim, o **${p.name}** está no catálogo por **${brl(p.priceCents)}**.${stockSentence(p)}`,
      refs: [p],
      toolCalls: [tool('search_products', { query: p.name, limit: 5 }, 1)],
    };
  },
];

function buildConversations(tenantId: Types.ObjectId, users: SeedUser[], products: SeedProduct[]) {
  const conversations: Record<string, unknown>[] = [];
  const messages: Record<string, unknown>[] = [];
  if (products.length === 0) return { conversations, messages };

  for (const user of users) {
    const total = int(2, 4);
    for (let c = 0; c < total; c++) {
      const conversationId = new Types.ObjectId();
      let at = between(addMs(user.createdAt, DAY), daysAgo(0.1));
      const builders = faker.helpers.arrayElements(EXCHANGES, { min: 1, max: 3 });
      const startedAt = at;
      let title = '';
      for (const build of builders) {
        const exchange = build(products);
        title ||= exchange.question.slice(0, 60).trim();
        const answeredAt = addMs(at, int(4, 15) * 1000);
        const base = { tenantId, conversationId, userId: user._id };
        messages.push(
          {
            ...base,
            role: 'user',
            content: exchange.question,
            status: 'completed',
            createdAt: at,
            updatedAt: at,
          },
          {
            ...base,
            role: 'assistant',
            content: exchange.answer,
            status: 'completed',
            productRefs: exchange.refs.map((p) => p._id),
            toolCalls: exchange.toolCalls,
            usage: {
              inputTokens: int(900, 2600),
              outputTokens: int(40, 320),
              model: config.OPENAI_MODEL,
            },
            createdAt: addMs(at, 1),
            updatedAt: answeredAt,
          },
        );
        at = addMs(answeredAt, int(1, 20) * 60_000);
      }
      const lastAnswer = messages.at(-1)!.updatedAt as Date;
      conversations.push({
        _id: conversationId,
        tenantId,
        userId: user._id,
        title,
        lastMessageAt: lastAnswer,
        messageCount: builders.length * 2,
        status: 'idle',
        createdAt: startedAt,
        updatedAt: lastAnswer,
      });
    }
  }
  return { conversations, messages };
}

// --- Tarefas e notificações ------------------------------------------------------------------

function catalogSummary(companyName: string, products: SeedProduct[]): string {
  const active = products.filter((p) => p.status === 'active');
  const byCategory = new Map<string, SeedProduct[]>();
  for (const p of active) byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), p]);
  const prices = active.map((p) => p.priceCents);
  const zeroStock = active.filter((p) => p.stock === 0).length;
  const archived = products.length - active.length;
  const categoryLines = [...byCategory.entries()]
    .sort(([, a], [, b]) => b.length - a.length)
    .map(([category, items]) => {
      const values = items.map((p) => p.priceCents);
      return `- **${category}**: ${items.length} ${items.length === 1 ? 'produto' : 'produtos'}, de ${brl(
        Math.min(...values),
      )} a ${brl(Math.max(...values))}.`;
    });
  return [
    '## Visão geral',
    `O catálogo da **${companyName}** tem **${active.length} produtos ativos** em **${byCategory.size} categorias**, com preços de ${brl(
      Math.min(...prices),
    )} a ${brl(Math.max(...prices))}.`,
    '',
    '## Categorias',
    ...categoryLines,
    '',
    '## Pontos de atenção',
    zeroStock === 0
      ? '- Nenhum produto ativo está com estoque zerado.'
      : `- ${zeroStock} ${zeroStock === 1 ? 'produto ativo está' : 'produtos ativos estão'} com estoque zerado.`,
    archived === 0
      ? '- Nenhum produto arquivado: todo o catálogo está visível para o assistente de IA.'
      : `- ${archived} ${archived === 1 ? 'produto arquivado não aparece' : 'produtos arquivados não aparecem'} para o assistente de IA.`,
  ].join('\n');
}

const TASK_QUEUES: Record<TaskType, QueueName> = {
  'report.products_pdf': 'reports',
  'import.products_csv': 'imports',
  'ai.catalog_summary': 'ai',
};

function buildTasksAndNotifications(
  tenantId: Types.ObjectId,
  company: DemoCompany,
  users: SeedUser[],
  products: SeedProduct[],
) {
  const tasks: Record<string, unknown>[] = [];
  const notifications: Record<string, unknown>[] = [];
  const notify = (
    user: SeedUser,
    type: string,
    title: string,
    body: string,
    createdAt: Date,
    extra: { link?: string; data?: Record<string, string>; unread?: boolean } = {},
  ) =>
    notifications.push({
      tenantId,
      userId: user._id,
      type,
      title,
      body,
      link: extra.link ?? null,
      data: extra.data ?? {},
      readAt: extra.unread ? null : addMs(createdAt, int(5, 600) * 60_000),
      createdAt,
      updatedAt: createdAt,
    });

  const importStats: ImportStatsDTO = {
    total: 12,
    created: 8,
    updated: 3,
    failed: 1,
    errors: [{ line: 9, message: 'Coluna price: informe um preço válido.' }],
  };
  // Notificações recentes: o TTL de `notifications` é de 180 dias (§12.10).
  const recent = (user: SeedUser) =>
    user.createdAt > daysAgo(120) ? user.createdAt : daysAgo(120);

  for (const user of users) {
    notify(
      user,
      'system',
      `Boas-vindas à ${company.name}!`,
      'Cadastre produtos, convide a equipe e tire dúvidas sobre o catálogo com o assistente de IA.',
      addMs(recent(user), 60_000),
    );
    if (user.role === 'member' && user.status === 'active') {
      notify(
        user,
        'system',
        'Dica: pergunte ao assistente',
        'Experimente perguntar "Qual o produto mais barato?" no chat.',
        between(daysAgo(7), daysAgo(0.2)),
        { link: '/chat', unread: true },
      );
    }
    if (user.role === 'member' || company.status === 'suspended') continue;

    const runs: { type: TaskType; failed: boolean; unread: boolean }[] = [
      { type: 'ai.catalog_summary', failed: false, unread: false },
      { type: 'import.products_csv', failed: false, unread: false },
      { type: 'report.products_pdf', failed: true, unread: true },
    ];
    for (const run of runs) {
      const taskId = new Types.ObjectId();
      const createdAt = run.unread
        ? between(daysAgo(3), daysAgo(0.05))
        : between(recent(user), daysAgo(4));
      const startedAt = addMs(createdAt, int(1, 5) * 1000);
      const finishedAt = addMs(startedAt, int(5, 90) * 1000);
      tasks.push({
        _id: taskId,
        tenantId,
        userId: user._id,
        type: run.type,
        status: run.failed ? 'failed' : 'completed',
        progress: run.failed ? 40 : 100,
        queue: TASK_QUEUES[run.type],
        jobId: taskId.toString(),
        idempotencyKey: `seed-${taskId.toString()}`,
        input:
          run.type === 'import.products_csv'
            ? { mediaFileId: new Types.ObjectId().toString() }
            : run.type === 'report.products_pdf'
              ? { filters: { status: 'active' } }
              : {},
        result: run.failed
          ? null
          : run.type === 'ai.catalog_summary'
            ? { summary: catalogSummary(company.name, products) }
            : { stats: importStats },
        error: run.failed
          ? {
              code: 'INTERNAL_ERROR',
              message: 'Não foi possível gerar o relatório. Tente novamente.',
            }
          : null,
        startedAt,
        finishedAt,
        attempts: run.failed ? 3 : 1,
        createdAt,
        updatedAt: finishedAt,
      });
      const done = !run.failed;
      notify(
        user,
        done ? 'task.completed' : 'task.failed',
        `${TASK_LABELS[run.type]}: ${done ? 'concluído' : 'falhou'}`,
        done
          ? 'Sua tarefa terminou. Clique para ver o resultado.'
          : 'Não foi possível gerar o relatório. Tente novamente.',
        finishedAt,
        {
          link: `/tarefas/${taskId.toString()}`,
          data: { taskId: taskId.toString() },
          unread: run.unread,
        },
      );
    }

    if (user.role === 'owner') {
      const joined = users.filter((u) => u.role !== 'owner');
      joined.forEach((member, index) =>
        notify(
          user,
          'invitation.accepted',
          'Convite aceito',
          `${member.name} entrou na equipe como ${ROLE_LABELS[member.role].toLowerCase()}.`,
          addMs(recent(member), 3600_000),
          { link: '/equipe', unread: index === joined.length - 1 },
        ),
      );
    }
  }
  return { tasks, notifications };
}

// ---------------------------------------------------------------------------------------------
// Orquestração
// ---------------------------------------------------------------------------------------------

async function seedCompany(
  company: DemoCompany,
  productCount: number,
  passwordHash: string,
): Promise<Credential[]> {
  const tenantId = new Types.ObjectId();
  const tenantCreatedAt = daysAgo(int(170, 180));
  const team = buildTeam(company, tenantCreatedAt);
  const owner = team[0]!;
  const suspendedAt = company.status === 'suspended' ? between(daysAgo(20), daysAgo(2)) : null;

  // Tenants é coleção de plataforma (sem plugin).
  await TenantModel.create(
    [
      {
        _id: tenantId,
        name: company.name,
        status: company.status,
        suspendedAt,
        createdBy: owner._id,
        createdAt: tenantCreatedAt,
        updatedAt: suspendedAt ?? tenantCreatedAt,
      },
    ],
    { timestamps: false },
  );

  // Daqui em diante o plugin de tenant injeta e confere o tenantId (§24.1).
  await runWithContext({ requestId: 'seed', tenantId: tenantId.toString() }, async () => {
    await UserModel.insertMany(
      team.map((user) => ({
        ...user,
        tenantId,
        passwordHash,
        platformRole: null,
        lastLoginAt: user.status === 'active' ? between(daysAgo(14), now) : null,
        updatedAt: user.createdAt,
      })),
    );
    await InvitationModel.insertMany(buildInvitations(company, owner));

    const authors = team.filter((user) => user.role !== 'member');
    const products = buildProducts(company.segment, productCount, authors, tenantCreatedAt);
    await ProductModel.insertMany(products);

    const active = products.filter((p) => p.status === 'active');
    const { conversations, messages } = buildConversations(tenantId, team, active);
    await ConversationModel.insertMany(conversations);
    await ChatMessageModel.insertMany(messages);

    const { tasks, notifications } = buildTasksAndNotifications(tenantId, company, team, products);
    await BackgroundTaskModel.insertMany(tasks);
    await NotificationModel.insertMany(notifications);

    logger.info(
      {
        company: company.name,
        users: team.length,
        products: products.length,
        conversations: conversations.length,
        tasks: tasks.length,
        notifications: notifications.length,
      },
      'empresa de demonstração criada',
    );
  });

  return team.map((user) => ({
    empresa: company.status === 'suspended' ? `${company.name} (suspensa)` : company.name,
    papel: ROLE_LABELS[user.role],
    email: user.email,
    status: user.status === 'active' ? 'ativo' : 'desativado',
  }));
}

/** Superadmin de demonstração (fora de produção), para entrar em /plataforma. */
async function ensureDemoSuperadmin(passwordHash: string): Promise<Credential | null> {
  if (isProduction) return null;
  // Busca global por email e criação sem tenant: script de plataforma (§10.3).
  await runAsPlatform(async () => {
    const existing = await UserModel.exists({ email: DEMO_SUPERADMIN.email });
    if (existing) return;
    await UserModel.create({
      tenantId: null,
      email: DEMO_SUPERADMIN.email,
      name: DEMO_SUPERADMIN.name,
      passwordHash,
      role: null,
      platformRole: 'superadmin',
      status: 'active',
    });
  });
  return {
    empresa: '— (plataforma)',
    papel: ROLE_LABELS.superadmin,
    email: DEMO_SUPERADMIN.email,
    status: 'ativo',
  };
}

function companiesFor(count: number): DemoCompany[] {
  return Array.from({ length: count }, (_, index) => {
    const demo = DEMO_COMPANIES[index];
    if (demo) return demo;
    const n = index + 1;
    return {
      name: faker.company.name().slice(0, 120),
      domain: `empresa${n}.demo`,
      status: 'active' as const,
      segment: EXTRA_SEGMENTS[index % EXTRA_SEGMENTS.length]!,
    };
  });
}

async function main(): Promise<void> {
  const options = parseOptions();
  await assertAllowed(options.force);
  faker.seed(42);

  await connectMongo();
  try {
    if (options.reset) await resetData();

    const companies = [...companiesFor(options.tenants), SUSPENDED_COMPANY];
    // Login é por email global (D-06): checagem de plataforma antes de gravar qualquer coisa.
    const taken = await UserModel.exists({
      email: mongoose.trusted({ $in: companies.map((c) => `owner@${c.domain}`) }),
    }).setOptions({ platform: true });
    if (taken) {
      throw new UsageError(
        'Os dados de demonstração já existem. Rode com --reset para recriá-los.',
      );
    }

    // Uma única derivação argon2id para a senha de demonstração (todas iguais por definição).
    const passwordHash = await hashPassword(DEMO_PASSWORD);
    const credentials: Credential[] = [];
    for (const company of companies) {
      const count = company.status === 'suspended' ? 6 : (options.products ?? int(15, 25));
      credentials.push(...(await seedCompany(company, count, passwordHash)));
    }
    const superadmin = await ensureDemoSuperadmin(passwordHash);
    if (superadmin) credentials.unshift(superadmin);

    console.log(
      `\nAmbiente de demonstração pronto. Senha de todos os usuários: ${DEMO_PASSWORD}\n`,
    );
    console.table(credentials);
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
      logger.fatal({ err }, 'falha no seed');
    }
    process.exit(1);
  });
