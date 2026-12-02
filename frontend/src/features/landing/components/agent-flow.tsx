import { Check, MessageCircleQuestion, PackageCheck, Search } from 'lucide-react';
import { Fragment } from 'react';

import { AGENT_POINTS } from '../content';

import { SectionHeading } from './section';

const NODES = [
  { icon: MessageCircleQuestion, title: 'Pergunta', detail: 'Alguém da equipe pergunta no chat.' },
  {
    icon: Search,
    title: 'Busca no catálogo',
    detail: 'O agente consulta os produtos ativos da sua empresa.',
  },
  {
    icon: PackageCheck,
    title: 'Resposta com produtos',
    detail: 'Texto em tempo real e cards com preço e categoria.',
  },
];

/** Linha do diagrama de fluxo do DS (§"Motion": `.flow-track` + `.flow-pulse` com `flow-dash`). */
function FlowConnector({ gradientId }: { gradientId: string }) {
  const path = 'M50 0 C 22 14, 78 26, 50 40';
  return (
    <svg viewBox='0 0 100 40' preserveAspectRatio='none' className='h-14 w-full overflow-visible'>
      <defs>
        <linearGradient id={gradientId} x1='0' y1='0' x2='1' y2='1'>
          {/* Cores do gradiente `flow-grad` do DS; no claro, tons da escala brand que aparecem
              sobre o fundo claro (decorativo, §22.4). */}
          <stop
            offset='0%'
            className='[stop-color:#b2ece1] light:[stop-color:var(--color-brand-300)]'
          />
          <stop
            offset='100%'
            className='[stop-color:#00bfab] light:[stop-color:var(--color-brand-600)]'
          />
        </linearGradient>
      </defs>
      <path
        d={path}
        pathLength={100}
        fill='none'
        stroke={`url(#${gradientId})`}
        strokeWidth={0.7}
        strokeLinecap='round'
        vectorEffect='non-scaling-stroke'
        className='flow-track'
      />
      <path
        d={path}
        pathLength={100}
        fill='none'
        stroke={`url(#${gradientId})`}
        strokeWidth={1.7}
        strokeLinecap='round'
        vectorEffect='non-scaling-stroke'
        className='flow-pulse animate-flow-dash'
      />
    </svg>
  );
}

/** §21.5 — bloco "Agente de IA" (OBJ-2) com o diagrama Pergunta → Busca → Resposta. */
export function AgentFlow() {
  return (
    <section
      id='agente'
      aria-labelledby='agente-titulo'
      className='relative overflow-hidden border-t border-ink/5 py-20 sm:py-28'
    >
      <div
        aria-hidden
        className='pointer-events-none absolute inset-x-0 -top-24 h-[440px] glow-section'
      />
      <div className='relative mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-14 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16'>
        <div>
          <SectionHeading
            eyebrow='Agente de IA'
            title='Respostas a partir dos dados do seu catálogo'
            titleId='agente-titulo'
            description='O agente não inventa preço: cada resposta sobre produtos vem de uma consulta ao catálogo da sua empresa. Se não encontrar, ele diz que não encontrou.'
          />
          <ul className='reveal mt-8 grid gap-3'>
            {AGENT_POINTS.map((point) => (
              <li
                key={point}
                className='flex items-start gap-3 text-[14px] leading-relaxed text-ink/80'
              >
                <span
                  aria-hidden
                  className='mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-400/15 text-accent'
                >
                  <Check className='size-3' />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div
          role='img'
          aria-label='Fluxo do agente: a pergunta da equipe vira uma busca no catálogo da empresa, que gera a resposta com os produtos encontrados.'
          className='reveal mx-auto w-full max-w-md rounded-[28px] border border-line bg-surface/70 p-5 shadow-card sm:p-6'
        >
          {NODES.map(({ icon: Icon, title, detail }, index) => (
            <Fragment key={title}>
              {index > 0 && <FlowConnector gradientId={`flow-grad-${index}`} />}
              <div className='flex items-center gap-4 rounded-2xl border border-ink/[0.07] bg-ink/[0.03] p-4'>
                <span className='flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-400/10 text-accent ring-1 ring-brand-400/20'>
                  <Icon className='size-5' />
                </span>
                <span className='grid gap-0.5'>
                  <span className='text-[15px] font-semibold text-fg'>{title}</span>
                  <span className='text-[13px] leading-relaxed text-fg-muted'>{detail}</span>
                </span>
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
