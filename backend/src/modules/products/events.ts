// §23.2 — eventos de domínio de produtos. `bridgeProductEvents()` (registrado no bootstrap da api)
// publica `product:changed` na sala `tenant:{id}` via Redis Pub/Sub (§16.3): as telas abertas de
// todos os usuários da empresa invalidam a listagem. Também registrado no worker (importação CSV).
import { EventEmitter } from 'node:events';

import { publishEvent } from '../../base/events/publisher.js';

export type ProductChangeAction = 'created' | 'updated' | 'deleted';

export interface ProductChangedEvent {
  tenantId: string;
  /** Ausente quando vários produtos mudaram de uma vez (importação CSV). */
  productId?: string;
  action: ProductChangeAction;
}

interface ProductEventMap {
  'product.changed': [ProductChangedEvent];
}

export const productEvents = new EventEmitter<ProductEventMap>();

export function bridgeProductEvents(): void {
  productEvents.on('product.changed', ({ tenantId, productId, action }) => {
    void publishEvent({ tenantId }, 'product:changed', { ...(productId && { productId }), action });
  });
}
