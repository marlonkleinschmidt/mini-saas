// Contrato entre frontend e backend: schemas Zod, constantes e DTOs são exportados a partir daqui.
export * from './constants/error-codes.js';
export * from './constants/permissions.js';
export * from './constants/roles.js';
export * from './schemas/auth.js';
export * from './schemas/common.js';
export * from './schemas/pagination.js';
export * from './schemas/tenants.js';
export type * from './types/auth.js';
export type * from './types/pagination.js';
