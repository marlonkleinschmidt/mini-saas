# Frontend e design system

SPA em React 19 + Vite, com TanStack Query, React Hook Form, Tailwind CSS v4 e componentes próprios.
Rotas visíveis em português, código em inglês; toda a interface em pt-BR.

## Rotas

Todas as páginas são carregadas com `React.lazy` (code splitting por rota) dentro de `Suspense` com skeleton do layout.

| Rota                        | Tela                                                                           | Acesso                          | Layout                      |
| --------------------------- | ------------------------------------------------------------------------------ | ------------------------------- | --------------------------- |
| `/entrar`                   | Login                                                                          | público (redireciona se logado) | PublicLayout                |
| `/cadastro`                 | Registro de empresa                                                            | público                         | PublicLayout                |
| `/esqueci-senha`            | Solicitar recuperação                                                          | público                         | PublicLayout                |
| `/redefinir-senha?token=`   | Nova senha                                                                     | público                         | PublicLayout                |
| `/convite?token=`           | Aceitar convite (mostra empresa e papel)                                       | público                         | PublicLayout                |
| `/`                         | Redireciona para `/produtos` (ou `/plataforma` se superadmin sem tenant)       | autenticado                     | —                           |
| `/produtos`                 | Dashboard: listagem de produtos                                                | todos os papéis                 | AppLayout                   |
| `/produtos/novo`            | Formulário de criação                                                          | owner, admin                    | AppLayout                   |
| `/produtos/:id`             | Detalhe do produto                                                             | todos                           | AppLayout                   |
| `/produtos/:id/editar`      | Formulário de edição                                                           | owner, admin                    | AppLayout                   |
| `/produtos/importar`        | Upload de CSV + modelo                                                         | owner, admin                    | AppLayout                   |
| `/chat`                     | Chat (nova conversa)                                                           | todos                           | AppLayout (modo tela cheia) |
| `/chat/:conversationId`     | Conversa existente                                                             | dono                            | AppLayout                   |
| `/notificacoes`             | Central de notificações                                                        | todos                           | AppLayout                   |
| `/tarefas` e `/tarefas/:id` | Tarefas em segundo plano e resultado (PDF, resumo, estatísticas da importação) | todos (próprias)                | AppLayout                   |
| `/equipe`                   | Usuários e convites                                                            | owner, admin                    | AppLayout                   |
| `/configuracoes/perfil`     | Nome e senha, sair de todos os dispositivos                                    | todos                           | AppLayout                   |
| `/configuracoes/empresa`    | Dados da empresa                                                               | owner (admin só leitura)        | AppLayout                   |
| `/plataforma`               | Empresas (listar, suspender), link para `/admin/queues`                        | superadmin                      | PlatformLayout              |
| `*`                         | 404 amigável                                                                   | —                               | —                           |

Guardas: `RequireAuth` (consulta `useMe()`; enquanto carrega mostra skeleton), `RequirePermission(permission)` (esconde/bloqueia; acesso direto por URL mostra tela "Sem permissão"). A autorização real é sempre do backend.

## Layout

- **AppLayout**: sidebar fixa ≥ 1024 px (logo, Produtos, Chat, Tarefas, Equipe*, Configurações), topbar com busca rápida de produtos, sino de notificações (badge com não lidas), menu do usuário (nome, empresa, papel, sair). < 1024 px: sidebar vira drawer acionado por botão hambúrguer; < 640 px: tabelas viram lista de cards.
- **PlatformLayout**: variante simplificada para superadmin.

## Organização do código

```text
frontend/src/
├── app/            # router, providers (Query, Auth, Socket, Toaster), layouts e páginas gerais
├── components/ui/  # componentes do design system (as telas importam só daqui)
├── lib/            # api (Axios), socket, query-client, format (datas/moeda), form, cn
├── styles/         # globals.css: tokens do DS em @theme + camada semântica
└── features/<x>/   # api/ (funções + query keys), hooks/, components/, pages/
```

Features: `auth`, `products`, `chat`, `notifications`, `tasks`, `team`, `settings`, `platform`.

## Padrões técnicos

- **API** (`lib/api.ts`): instância Axios `baseURL: import.meta.env.VITE_API_BASE_URL`, `withCredentials: true`; interceptor de request injeta `X-CSRF-Token` lido do cookie; interceptor de response faz refresh single-flight em 401 e normaliza erros para `ApiError { code, message, details, status }`.
- **Cada feature** tem `api/*.ts` (funções tipadas), `hooks/` com `useProducts`, `useProduct`, `useCreateProduct` etc. e query keys centralizadas (`productKeys.list(filters)`).
- **TanStack Query**: `staleTime` 30 s (padrão), 5 min (produtos), `retry` 1 (não retenta 4xx), `refetchOnWindowFocus` apenas para notificações/tarefas. Mutations invalidam as keys afetadas; eventos de socket atualizam o cache via `queryClient.setQueryData`/`invalidateQueries`.
- **Socket** (`lib/socket.ts`): conecta após autenticar (`withCredentials: true`, `path: VITE_SOCKET_PATH`, `transports: ['websocket', 'polling']`), reconexão exponencial; provider registra handlers globais (notificações, tarefas, `session:revoked`); o chat registra handlers por conversa.
- **Disparo de tarefas** (hook `useStartTask`): mutation → botão com spinner até o 202 → toast "Você será notificado quando ficar pronto." → botão liberado; nenhuma tela bloqueada.
- **Datas**: helpers `formatDateTime(iso)`, `formatRelative(iso)` em `lib/format.ts` usando `date-fns` com `ptBR` e `formatInTimeZone(date, 'America/Sao_Paulo', ...)`.
- **Moeda**: `formatBRL(cents)`.
- **Erros de formulário**: `applyApiErrors(form, error)` mapeia `details` do backend para `setError` do RHF.
- **Acessibilidade**: componentes de UI com roles/ARIA corretos (Dialog com focus trap e `Esc`, Dropdown navegável por setas), alvos de toque ≥ 44 px, `prefers-reduced-motion` desativa animações decorativas.
- **Build**: `vite build` com `build.emptyOutDir: true` e script `"build": "rm -rf dist && tsc -b && vite build"` (usar `rimraf` ou `node -e` para compatibilidade com Windows); `manualChunks` para separar `react`, `@tanstack`, `socket.io-client`.

## Design system

A referência visual obrigatória é `design_system/design-system.html`: toda cor, raio, sombra, fonte
e animação usada no frontend existe lá. Os tokens estão em `frontend/src/styles/globals.css`, com
as escalas padrão do Tailwind zeradas no `@theme` (classes fora do DS não são geradas).

| Grupo               | Tokens                                                                                                                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipografia          | `--font-sans: "Inter Variable", ui-sans-serif, system-ui, sans-serif` (pacote `@fontsource-variable/inter`); escalas `--text-xs` (0.75rem) · `--text-sm` (0.875rem) · `--text-base` (1rem) · `--text-lg` (1.125rem) · `--text-4xl` (2.25rem); pesos 500/600/700; `--leading-snug: 1.375`, `--leading-relaxed: 1.625` |
| Cor de marca (teal) | `--color-brand-200: oklch(86% 0.085 182)` · `-300: oklch(70% 0.13 183)` · `-400: oklch(60% 0.118 184.704)` · `-500: oklch(53% 0.104 186)` · `-600: oklch(46% 0.088 187)` · `-700: oklch(39% 0.072 188)`                                                                                                              |
| Superfícies (night) | `--color-night-950: oklch(15.5% 0.008 190)` · `-900: oklch(17.8% 0.011 190)` · `-850: oklch(20.5% 0.015 190)` · `-800: oklch(22.5% 0.018 189)`                                                                                                                                                                       |
| Raios               | `--radius-xl: 0.75rem` · `--radius-2xl: 1rem` · `--radius-3xl: 1.5rem`                                                                                                                                                                                                                                               |
| Espaçamento         | `--spacing: 0.25rem` (escala Tailwind)                                                                                                                                                                                                                                                                               |
| Containers          | `xs 20rem` · `md 28rem` · `xl 36rem` · `2xl 42rem` · `3xl 48rem` · `4xl 56rem` · `6xl 72rem`                                                                                                                                                                                                                         |
| Efeitos             | blur `sm 8px` · `md 12px` · `xl 24px` · `2xl 40px` · `3xl 64px` (superfícies com vidro)                                                                                                                                                                                                                              |
| Movimento           | `--ease-out`, `--ease-in-out`, duração padrão 150 ms; animações `float` (7 s), `float-slow` (11 s), `orb-breathe` (5 s), `pulse-glow` (5 s), `orbit` (26 s), `spin`                                                                                                                                                  |

Camada semântica (D-22 do PRD): `--primary` = `brand-400` com texto `night-950` (contraste 5,3:1)
e hover `brand-300`; foco em `brand-400`; bordas translúcidas (branco 8%); texto secundário branco
60%; `--danger` `#ff5f57`, `--warning` `#f5b44c` e `--success` `brand-300`. O tema escuro é o
padrão.

### Componentes

Cada componente espelha uma seção do design system, com variantes por props e `className` composável (`cn()` = `clsx` + `tailwind-merge`):
`Button` (primary/secondary/ghost/danger; sm/md/lg; `loading`), `IconButton`, `Input`, `Textarea`, `Select`, `Combobox`, `Checkbox`, `Switch`, `PriceInput`, `FormField` (label + erro + hint), `Card`, `Badge` (status/categoria), `Avatar`, `Table` (+ versão card mobile), `Pagination`, `Tabs`, `Dialog`, `ConfirmDialog`, `Drawer`, `Dropdown`, `Popover`, `Tooltip`, `Toast`/`Toaster`, `Skeleton`, `Spinner`, `ProgressBar`, `EmptyState`, `ErrorState`, `FileDropzone`, `PageHeader`, `GlowOrb` (decorativo).

## Acessibilidade e responsividade

- Telas conferidas de 320 px a 1440+ px; abaixo de 1024 px a navegação lateral vira drawer e abaixo
  de 640 px as tabelas viram cards.
- Toda tela tem estados de carregamento (skeleton), vazio e erro com "Tentar novamente".
- Foco visível, navegação por teclado, alvos de toque de 44 px, `aria-live` para toasts e respostas
  do chat, `prefers-reduced-motion` desliga as animações decorativas.
