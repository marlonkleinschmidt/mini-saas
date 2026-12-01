// §16.3 — eventos servidor → cliente (Socket.IO). Cliente → servidor: nenhum na v1 (ações via REST).
export const SOCKET_EVENTS = {
  notificationNew: 'notification:new',
  notificationUnreadCount: 'notification:unread-count',
  taskUpdated: 'task:updated',
  productChanged: 'product:changed',
  sessionRevoked: 'session:revoked',
  chatMessageStatus: 'chat:message.status',
  chatMessageDelta: 'chat:message.delta',
  chatMessageCompleted: 'chat:message.completed',
  chatMessageFailed: 'chat:message.failed',
} as const;
export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

// Canal Redis Pub/Sub (redis_cache) que o worker e a api usam para chegar aos sockets (§16.1).
export const APP_EVENTS_CHANNEL = 'app:events';
