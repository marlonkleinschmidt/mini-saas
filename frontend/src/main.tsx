import '@fontsource-variable/inter';
import './styles/globals.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { z } from 'zod';

import { Providers } from './app/providers';
import { router } from './app/router';
import { initTheme } from './lib/theme';

// Mensagens padrão do Zod em pt-BR (os schemas compartilhados já trazem as próprias na maioria).
z.config(z.locales.pt());

initTheme();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado.');
}

createRoot(rootElement).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
