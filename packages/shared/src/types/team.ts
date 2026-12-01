import type { TenantDTO } from './auth.js';
import type { InvitableRole, InvitationStatus } from '../constants/roles.js';

// §14.5 — GET /api/tenant.
export interface TenantDetailsDTO extends TenantDTO {
  stats: { users: number; products: number };
}

// §14.7 — convites. `status` já considera a expiração (pendente vencido → 'expired').
export interface InvitationDTO {
  id: string;
  email: string;
  role: InvitableRole;
  status: InvitationStatus;
  expiresAt: string;
  invitedBy: { id: string; name: string } | null;
  createdAt: string;
}

// §14.4 — GET /api/auth/invitations/:token.
export interface InvitationPreviewDTO {
  email: string;
  role: InvitableRole;
  tenantName: string;
  expiresAt: string;
}

/** Resposta com mensagem genérica (ex.: forgot-password). */
export interface MessageDTO {
  message: string;
}
