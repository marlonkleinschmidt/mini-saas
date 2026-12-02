import type { TenantDTO } from './auth.js';
import type { QueueName } from '../constants/queues.js';

// §14.13 — empresa vista pelo superadmin (sem dados de domínio, só contagens).
export interface PlatformTenantDTO extends TenantDTO {
  suspendedAt: string | null;
  createdAt: string;
  usersCount: number;
  productsCount: number;
}

// Contagem de jobs de uma fila BullMQ.
export interface QueueCountsDTO {
  waiting: number;
  active: number;
  delayed: number;
  completed: number;
  failed: number;
}

// §14.13 — GET /api/platform/stats.
export interface PlatformStatsDTO {
  tenants: { total: number; active: number; suspended: number };
  users: number;
  products: number;
  queues: Record<QueueName, QueueCountsDTO>;
}
