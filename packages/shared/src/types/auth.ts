import type { Permission } from '../constants/permissions.js';
import type { PlatformRole, TenantRole, TenantStatus, UserStatus } from '../constants/roles.js';

// §14.4 — DTOs de resposta. Datas em ISO 8601 UTC.
export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: TenantRole | null;
  platformRole: PlatformRole | null;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface TenantDTO {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
}

/** Resposta de register/login/refresh. `tenant` é null para o superadmin. */
export interface AuthSessionDTO {
  user: UserDTO;
  tenant: TenantDTO | null;
}

/** `GET /api/auth/me`. */
export interface MeDTO extends AuthSessionDTO {
  permissions: Permission[];
}

/** `GET /api/auth/csrf`. */
export interface CsrfDTO {
  csrfToken: string;
}
