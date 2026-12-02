# Tempo real

Socket.IO roda no mesmo servidor HTTP da api, em `/socket.io` (mesma origem do frontend).

## Arquitetura

- worker e api publicam eventos no canal Redis **`app:events`** (redis_cache) no formato
  `{ target: { userId?, tenantId? }, event, data }`;
- cada réplica da api assina o canal e entrega com `io.local.to(sala)`: cada réplica só fala com os
  próprios sockets, então com N réplicas cada evento chega uma única vez;
- o `@socket.io/redis-adapter` (também no redis_cache) mantém salas coerentes entre réplicas; em
  produção o Traefik usa sticky session por cookie.

## Conexão

- O handshake confere `Host` e `Origin` (mesmas regras de `ALLOWED_HOSTS` e `CORS_ORIGINS`) e a
  sessão pelo cookie do access token: JWT válido, usuário ativo, `tokenVersion` atual e empresa
  ativa.
- Recusas: `UNAUTHENTICATED` (o cliente faz um refresh e reconecta) e `TENANT_SUSPENDED`.
- O servidor coloca o socket nas salas `user:{userId}` e `tenant:{tenantId}`; o cliente não escolhe
  salas e não envia eventos (ações sempre por REST).
- A cada 15 minutos as conexões abertas são revalidadas; sessão revogada (sair de todos os
  dispositivos, troca de senha, desativação) recebe `session:revoked` e é desconectada.
- Suspensão de empresa pela plataforma publica `session:revoked` para a sala `tenant:{id}`: cada
  réplica avisa e desconecta na hora os próprios sockets da empresa, sem esperar a revalidação.

## Eventos

| Evento                      | Sala                         | Payload                                        | No frontend                       |
| --------------------------- | ---------------------------- | ---------------------------------------------- | --------------------------------- |
| `notification:new`          | `user:{id}`                  | notificação                                    | toast com "Ver detalhes" + lista  |
| `notification:unread-count` | `user:{id}`                  | `{ count }`                                    | badge do sino                     |
| `task:updated`              | `user:{id}`                  | tarefa                                         | status/progresso em `/tarefas`    |
| `product:changed`           | `tenant:{id}`                | `{ productId, action }`                        | recarrega listagem/detalhe        |
| `session:revoked`           | `user:{id}` ou `tenant:{id}` | `{ reason }`                                   | logout forçado                    |
| `chat:message.status`       | `user:{id}`                  | `{ conversationId, messageId, status, step? }` | "Consultando produtos..."         |
| `chat:message.delta`        | `user:{id}`                  | `{ conversationId, messageId, delta, seq }`    | texto da resposta em streaming    |
| `chat:message.completed`    | `user:{id}`                  | mensagem completa (com `products`)             | substitui a mensagem em streaming |
| `chat:message.failed`       | `user:{id}`                  | `{ conversationId, messageId, error }`         | erro + "Tentar novamente"         |

No chat, `step` ∈ `thinking`, `searching_products`, `writing`. Os deltas saem no máximo a cada
100 ms; `seq` ordena os pedaços de uma tentativa e recomeça em 0 quando a resposta é refeita (o
`chat:message.status` com `thinking` marca o recomeço). Ao reconectar, o frontend recarrega
notificações, tarefas e as mensagens da conversa aberta (eventos emitidos durante a desconexão não
são reenviados).

Os handlers do chat ficam ativos enquanto a tela `/chat` está aberta. Ao abrir (ou voltar para)
uma conversa, a timeline é sempre recarregada: a resposta que terminou com o usuário em outra tela
aparece concluída. Se a tela abrir no meio de uma resposta, o texto parcial salvo no servidor é
exibido até a conclusão, porque os deltas anteriores não são reenviados.
