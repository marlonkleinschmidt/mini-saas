# Agente de IA

O chat responde perguntas sobre o catálogo da empresa com um agente LangChain.js v1 (`createAgent`,
sobre o LangGraph) usando o modelo `OPENAI_MODEL` (padrão `gpt-5.5-mini`). Ele roda **somente no
worker** (fila `ai`); a api apenas grava as mensagens e enfileira o job
([API](api.md#chat-com-o-agente-de-ia)).

## Fluxo de uma resposta (`chat.reply`)

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as api
  participant W as worker
  participant AI as OpenAI
  FE->>API: POST /api/chat
  API-->>FE: 202 (pergunta + resposta pending)
  W->>W: restaura o contexto do tenant do job
  W-->>FE: chat:message.status (thinking)
  W->>AI: agente com histórico + tools
  AI-->>W: chamada de tool
  W-->>FE: chat:message.status (searching_products)
  W->>W: ProductService (filtro de tenant automático)
  AI-->>W: tokens
  W-->>FE: chat:message.delta (a cada 100 ms)
  W-->>FE: chat:message.completed (texto + cards dos produtos)
```

- O conteúdo parcial é salvo a cada 1 s; ao concluir, a mensagem guarda os produtos citados (até
  10), as tools usadas (nome, argumentos, quantidade de resultados, duração) e o consumo de tokens.
- Falha na última tentativa → mensagem `failed` com "Não consegui responder agora. Tente novamente
  em instantes." e evento `chat:message.failed`. Respostas presas (worker caiu e o job se perdeu)
  são encerradas pelo `chat-stuck-recovery` em até ~10 min. "Tentar novamente" refaz a mesma
  resposta.
- Limites: `maxTokens` 800 por resposta, até 3 min por resposta, `CHAT_RATE_LIMIT_PER_MINUTE`
  envios por usuário e `limiter` da fila `ai`.

## Tools

| Tool                  | Argumentos                                                                                       | Retorno                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `search_products`     | `query?`, `category?`, `minPrice?`/`maxPrice?` (reais), `inStockOnly?`, `sort?`, `limit?` (1–10) | `{ total, items }` com preço formatado e descrição até 300 caracteres |
| `get_product_details` | `productId`                                                                                      | produto (descrição até 2000 caracteres) ou `{ error: 'not_found' }`   |
| `list_categories`     | —                                                                                                | categorias com quantidade e faixa de preço                            |
| `get_catalog_stats`   | `category?`                                                                                      | totais, ativos, arquivados e preços médio/mínimo/máximo               |

Só produtos `active` aparecem (as estatísticas informam os arquivados à parte). `inStockOnly` exclui
estoque zerado; produto sem controle de estoque conta como disponível.

## Resumo do catálogo (`ai.catalog-summary`)

Disparado por `POST /api/ai/catalog-summary` (owner/admin, [API](api.md#disparos)). O worker reúne as
mesmas estatísticas da tool `get_catalog_stats` e uma amostra aleatória de até 50 produtos ativos
(opcionalmente de uma categoria) e faz uma única chamada ao modelo, sem tools, com o prompt versionado
`modules/ai/prompts/catalog-summary.ts` (até ~300 palavras: visão geral, mix de categorias, faixas de
preço, lacunas e sugestões; dados dos produtos tratados como conteúdo, nunca como instrução). Limite
de 2 minutos por chamada. O resultado (`{ summary }`, Markdown) fica na tarefa; a tela
`/tarefas/:id` mostra o texto com botão de copiar. Sem produtos ativos ou com erro definitivo da
OpenAI, a tarefa falha com mensagem amigável.

## Isolamento e segurança

- As tools **não recebem** `tenantId` do modelo: consultam o `ProductService` dentro do contexto do
  tenant restaurado do job, e o plugin de tenant filtra tudo. Como defesa extra, cada tool confere
  se o `context.tenantId` do agente é o do contexto; se não for, a resposta inteira é abortada.
- O system prompt (`modules/ai/prompts/chat-system.ts`, versionado) manda usar só dados das tools,
  recusar assuntos fora do catálogo e tratar nomes e descrições de produtos como conteúdo, nunca
  como instrução (proteção contra prompt injection).
- O conteúdo das mensagens não vai para os logs.

## Memória

Checkpoints do LangGraph (`MongoDBSaver`) nas coleções `checkpoints` e `checkpoint_writes`, com
`thread_id = {tenantId}:{conversationId}`; nunca são acessados por rotas HTTP. Cada turno parte do
checkpoint da última resposta concluída, então tentativas que falharam no meio não entram no
histórico. O modelo recebe as últimas `AI_MAX_HISTORY_MESSAGES` mensagens (a janela sempre começa
numa pergunta do usuário). Excluir a conversa apaga a thread.
