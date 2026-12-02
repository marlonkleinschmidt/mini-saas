import {
  Bell,
  Bot,
  FileSpreadsheet,
  LayoutGrid,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

import type { ProductSummaryDTO } from '@mini-saas/shared';

/*
 * Textos da landing (§21.5). Regra: descrever só o que o sistema faz de verdade — cada card aponta
 * para os RF da §4 da PRD — e nada de preços, números de clientes, logos ou depoimentos (§1.4).
 */

export interface NavLink {
  href: `#${string}`;
  label: string;
}

export const NAV_LINKS: NavLink[] = [
  { href: '#funcionalidades', label: 'Funcionalidades' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#agente', label: 'Agente de IA' },
  { href: '#perguntas', label: 'Perguntas' },
];

export interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
}

export const FEATURES: Feature[] = [
  {
    // RF-11 a RF-14
    icon: LayoutGrid,
    title: 'Catálogo organizado',
    description:
      'Busca, filtros por categoria, preço e status, imagens, SKU e estoque em uma lista que funciona no computador e no celular.',
  },
  {
    // RF-18 a RF-22
    icon: Bot,
    title: 'Agente de IA que consulta o catálogo',
    description:
      'Respostas em tempo real com cards dos produtos citados, histórico de conversas e memória dentro de cada conversa.',
  },
  {
    // RF-06, RF-09, RF-15
    icon: UsersRound,
    title: 'Equipe com papéis',
    description:
      'Dono, administrador e membro, com convites por email. Quem só consulta o catálogo não consegue alterá-lo.',
  },
  {
    // RF-16, RF-17, RF-23
    icon: FileSpreadsheet,
    title: 'Importação e relatórios em segundo plano',
    description:
      'Planilha CSV, PDF do catálogo e resumo por IA são processados sem travar a tela: continue trabalhando enquanto isso.',
  },
  {
    // RF-24 a RF-26
    icon: Bell,
    title: 'Notificações em tempo real',
    description:
      'Um aviso aparece quando cada tarefa termina, e a central de notificações guarda o histórico.',
  },
  {
    // OBJ-1, RNF-02
    icon: ShieldCheck,
    title: 'Dados isolados por empresa',
    description:
      'Cada empresa só enxerga os próprios produtos, inclusive pelo agente de IA. As sessões são protegidas.',
  },
];

export interface Step {
  title: string;
  description: string;
}

export const STEPS: Step[] = [
  {
    title: 'Crie a conta da empresa',
    description: 'Informe o nome da empresa, o seu nome, email e senha. Você entra como dono.',
  },
  {
    title: 'Cadastre ou importe seus produtos',
    description:
      'Um a um pelo formulário, com imagem, ou de uma vez por planilha CSV a partir do modelo.',
  },
  {
    title: 'Sua equipe pergunta ao agente',
    description:
      'Convide a equipe por email e deixe o agente responder sobre preços, categorias e disponibilidade.',
  },
];

/** Bloco "Agente de IA" (OBJ-2): o que o agente consulta, fiel às tools do backend (§17). */
export const AGENT_POINTS: string[] = [
  'Busca produtos ativos por nome, categoria, faixa de preço e estoque.',
  'Lista as categorias com a quantidade de produtos e a faixa de preço de cada uma.',
  'Mostra cards com nome, preço e categoria dos produtos citados na resposta.',
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ: FaqItem[] = [
  {
    question: 'O agente pode inventar preços ou produtos?',
    answer:
      'Ele é instruído a responder sobre produtos só a partir de consultas ao catálogo da sua empresa. Os preços e os cards mostrados vêm dos dados cadastrados; se não encontrar o que foi pedido, ele diz que não encontrou.',
  },
  {
    question: 'Outras empresas conseguem ver meus produtos?',
    answer:
      'Não. Cada empresa só acessa os próprios dados, e o agente de IA consulta apenas o catálogo da empresa de quem está perguntando.',
  },
  {
    question: 'Como minha equipe entra?',
    answer:
      'Por convite: o dono ou um administrador informa o email e o papel da pessoa, que recebe um link válido por 7 dias para criar o acesso.',
  },
  {
    question: 'Posso trazer meu catálogo de uma planilha?',
    answer:
      'Sim. Baixe o modelo CSV, preencha e envie: a importação roda em segundo plano, aceita até 10.000 linhas e mostra os erros linha a linha.',
  },
  {
    question: 'Quem pode alterar o catálogo?',
    answer:
      'O dono e os administradores criam, editam, importam e excluem produtos. Membros consultam o catálogo e usam o chat.',
  },
  {
    question: 'Funciona no celular?',
    answer: 'Sim. Todas as telas se adaptam de 320 px em diante, nos temas claro e escuro.',
  },
];

/* -------------------------------------------------------------------------------------------- */
/* Demonstração do chat no hero (§21.5): produtos fictícios e genéricos de uma "Loja Exemplo".  */
/* Tipados com o DTO real para quebrar no typecheck se o contrato do chat mudar.                */
/* -------------------------------------------------------------------------------------------- */

export interface ShowcaseScene {
  question: string;
  /** Markdown da resposta (entra palavra a palavra). */
  answer: string;
  products: ProductSummaryDTO[];
  /** Descrição da cena para leitores de tela (legenda da figura). */
  caption: string;
}

const demoProduct = (
  id: string,
  name: string,
  priceCents: number,
  category: string,
): ProductSummaryDTO => ({ id, name, priceCents, category, image: null });

export const SHOWCASE_SCENES: ShowcaseScene[] = [
  {
    question: 'Quais produtos custam menos de R$ 100?',
    answer:
      'Encontrei **3 produtos** ativos abaixo de R$ 100,00:\n\n' +
      '- Caderno pautado A5 — R$ 24,90\n' +
      '- Caneca de cerâmica 350 ml — R$ 39,90\n' +
      '- Garrafa térmica 500 ml — R$ 89,90',
    products: [
      demoProduct('demo-1', 'Caderno pautado A5', 2490, 'Papelaria'),
      demoProduct('demo-2', 'Caneca de cerâmica 350 ml', 3990, 'Cozinha'),
      demoProduct('demo-3', 'Garrafa térmica 500 ml', 8990, 'Cozinha'),
    ],
    caption:
      'Demonstração: uma pessoa da equipe pergunta quais produtos custam menos de R$ 100 e o agente responde com três produtos do catálogo, com preço e categoria.',
  },
  {
    question: 'Quais categorias vocês têm?',
    answer:
      'O catálogo tem **4 categorias** com produtos ativos:\n\n' +
      '- Cozinha — 12 produtos\n' +
      '- Papelaria — 9 produtos\n' +
      '- Escritório — 7 produtos\n' +
      '- Casa — 5 produtos',
    products: [],
    caption:
      'Demonstração: uma pessoa da equipe pergunta quais categorias existem e o agente lista as quatro categorias com a quantidade de produtos ativos.',
  },
  {
    question: 'Qual o produto mais caro?',
    answer: 'O produto ativo mais caro do catálogo é a **Cadeira de escritório ergonômica**.',
    products: [demoProduct('demo-4', 'Cadeira de escritório ergonômica', 129900, 'Escritório')],
    caption:
      'Demonstração: uma pessoa da equipe pergunta qual o produto mais caro e o agente responde com o card da cadeira de escritório.',
  },
];

/** Ritmo da demonstração (ms). */
export const SHOWCASE_TIMING = {
  typeChar: 35,
  beforeSend: 450,
  thinking: 700,
  searching: 1200,
  writingStart: 350,
  word: 40,
  hold: 5000,
} as const;
