// D-02 / §13 — papéis do tenant e papel de plataforma (campo separado `platformRole`).
export const TENANT_ROLES = ['owner', 'admin', 'member'] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export const PLATFORM_ROLES = ['superadmin'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

// §12.1 / §12.2
export const TENANT_STATUSES = ['active', 'suspended'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
