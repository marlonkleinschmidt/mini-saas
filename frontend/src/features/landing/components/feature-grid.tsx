import { Card } from '../../../components/ui';
import { FEATURES } from '../content';

import { LandingSection } from './section';

/** §21.5 — seis cards de funcionalidades (cada um aponta para RF da §4, ver `content.ts`). */
export function FeatureGrid() {
  return (
    <LandingSection
      id='funcionalidades'
      eyebrow='Funcionalidades'
      title='Tudo o que a equipe precisa para cuidar do catálogo'
      description='Do cadastro dos produtos às respostas do agente de IA, com cada empresa no seu próprio espaço.'
    >
      <ul className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <li key={title} className='reveal'>
            <Card className='h-full p-6'>
              <span
                aria-hidden
                className='flex size-11 items-center justify-center rounded-2xl bg-brand-400/10 text-accent ring-1 ring-brand-400/20'
              >
                <Icon className='size-5' />
              </span>
              <h3 className='mt-5 text-[17px] leading-snug font-semibold tracking-[-0.015em] text-fg'>
                {title}
              </h3>
              <p className='mt-2 text-[14px] leading-relaxed text-fg-muted'>{description}</p>
            </Card>
          </li>
        ))}
      </ul>
    </LandingSection>
  );
}
