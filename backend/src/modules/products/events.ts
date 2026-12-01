// §23.2 — eventos de domínio de produtos. O listener que publica `product:changed` na sala
// `tenant:{id}` via Redis Pub/Sub é registrado no bootstrap da api (Sprint 7).
import { EventEmitter } from 'node:events';

export type ProductChangeAction = 'created' | 'updated' | 'deleted';

export interface ProductChangedEvent {
  tenantId: string;
  productId: string;
  action: ProductChangeAction;
}

interface ProductEventMap {
  'product.changed': [ProductChangedEvent];
}

export const productEvents = new EventEmitter<ProductEventMap>();
