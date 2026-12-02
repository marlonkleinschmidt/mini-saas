# Filas e agendamentos

O BullMQ usa o **redis_queue** (exclusivo, `noeviction`). A api só enfileira; os jobs rodam no
serviço **worker**, um `Worker` por fila. O serviço **scheduler** apenas registra os agendamentos.

## Filas

| Fila          | Jobs                                                                            | Concorrência            | Tentativas / backoff |
| ------------- | ------------------------------------------------------------------------------- | ----------------------- | -------------------- |
| `ai`          | `chat.reply`, `ai.catalog-summary`                                              | `WORKER_CONCURRENCY_AI` | 2 / exponencial 5 s  |
| `email`       | `email.send`                                                                    | 5                       | 5 / exponencial 30 s |
| `reports`     | `report.products-pdf`                                                           | 2                       | 3 / exponencial 10 s |
| `imports`     | `import.products-csv`                                                           | 2                       | 3 / exponencial 10 s |
| `maintenance` | `tokens.cleanup`, `media.orphans-cleanup`, `tasks.prune`, `chat.stuck-recovery` | 1                       | 3 / exponencial 60 s |

A fila `ai` tem `limiter` de 50 jobs por minuto (proteção da cota da OpenAI). O `chat.reply` usa
`jobId = chat-{id da resposta}` (com um sufixo novo a cada "tentar novamente") e ignora respostas
que já terminaram. Erros 4xx da OpenAI (exceto 408/409/429) e chave ausente não são repetidos.

Os jobs de tarefas (`report.products-pdf`, `import.products-csv`, `ai.catalog-summary`) usam
`jobId = taskId`. O worker escolhe o processador pelo nome do job; nome desconhecido falha sem nova
tentativa.

- **`report.products-pdf`**: uma única leitura do banco (cursor) grava as linhas em arquivos
  temporários em `MEDIA_ROOT/tmp` (NDJSON para o PDF e o CSV do anexo), monta o PDF com PDFKit e o
  finaliza com pdf-lib (marca d'água, metadados, anexo). O arquivo vai para o armazenamento de media
  como privado e o id é salvo na tarefa antes do fim: uma nova tentativa reaproveita o PDF pronto.
- **`import.products-csv`**: lê o CSV em stream (`csv-parse`) duas vezes: a primeira confere
  cabeçalho, formato e limite de linhas (erro → falha definitiva, nada gravado); a segunda valida
  cada linha e grava em lotes de 500 com `tenantBulkUpsert` (upsert por SKU). Ao terminar, publica
  `product.changed` para as listas abertas recarregarem.
- **`ai.catalog-summary`**: ver [Agente de IA](agente-ia.md#resumo-do-catalogo-aicatalog-summary).

## Ciclo de vida de uma tarefa

Todo processador é criado com `createProcessor` (`backend/src/base/jobs`), que:

1. valida o payload com Zod (inválido → falha definitiva, sem nova tentativa);
2. restaura o contexto do tenant a partir do payload (`tenantId`, `userId`, `requestId`);
3. se o job tem `taskId`: marca a tarefa como `running` e publica `task:updated`;
4. repassa o progresso (`reportProgress`) para a tarefa, no máximo uma vez por segundo;
5. no sucesso: tarefa `completed` com o resultado, notificação `task.completed` e eventos
   `notification:new`, `notification:unread-count` e `task:updated`;
6. na falha **da última tentativa**: tarefa `failed` com mensagem amigável e notificação
   `task.failed`. Falhas intermediárias só geram log `warn`.

```mermaid
sequenceDiagram
  participant FE as Frontend
  participant API as api
  participant RQ as redis_queue
  participant W as worker
  participant RC as redis_cache (Pub/Sub)
  FE->>API: POST de disparo
  API->>API: cria background_tasks (queued)
  API->>RQ: add job (jobId = taskId)
  API-->>FE: 202 { task }
  RQ->>W: job
  W->>RC: task:updated (running / progresso)
  W->>RC: notification:new + unread-count + task:updated
  RC->>API: subscriber app:events
  API-->>FE: socket (sala user:{id})
```

## Agendamentos (serviço `scheduler`)

Aplicados com `upsertJobScheduler` a cada start do serviço (horários em `America/Sao_Paulo`). Um
agendamento removido do código (`modules/maintenance/schedules.ts`) é apagado do Redis no próximo
deploy.

| Id                      | Job                     | Padrão        | O que faz                                                                            |
| ----------------------- | ----------------------- | ------------- | ------------------------------------------------------------------------------------ |
| `tokens-cleanup`        | `tokens.cleanup`        | `15 * * * *`  | convites pendentes vencidos → `expired`; apaga refresh tokens revogados há > 7 dias  |
| `media-orphans-cleanup` | `media.orphans-cleanup` | `30 3 * * *`  | apaga arquivos órfãos há > 24 h (disco + registro) e uploads temporários abandonados |
| `tasks-prune`           | `tasks.prune`           | `0 4 * * *`   | apaga tarefas finalizadas há > 90 dias; o PDF de relatório delas vira órfão          |
| `chat-stuck-recovery`   | `chat.stuck-recovery`   | `*/5 * * * *` | respostas do chat paradas há > 5 min sem job vivo na fila `ai` → `failed` + evento   |

## Monitor (Bull Board)

`/admin/queues`, somente superadmin. Em desenvolvimento: <http://localhost:5173/admin/queues>
(passa pelo proxy do Vite).
