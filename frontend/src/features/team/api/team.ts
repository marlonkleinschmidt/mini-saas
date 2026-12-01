// §14.6 / §14.7 — usuários e convites da empresa da sessão.
import { api } from '../../../lib/api';

import type {
  CreateInvitationInput,
  InvitationDTO,
  InvitationListQuery,
  Paginated,
  TenantRole,
  UserDTO,
  UserListQuery,
  UserStatus,
} from '@mini-saas/shared';

type Data<T> = { data: T };

export async function listUsers(query: Partial<UserListQuery>): Promise<Paginated<UserDTO>> {
  const response = await api.get<Paginated<UserDTO>>('/users', { params: query });
  return response.data;
}

export async function updateUserRole(id: string, role: TenantRole): Promise<UserDTO> {
  const response = await api.patch<Data<UserDTO>>(`/users/${id}/role`, { role });
  return response.data.data;
}

export async function updateUserStatus(id: string, status: UserStatus): Promise<UserDTO> {
  const response = await api.patch<Data<UserDTO>>(`/users/${id}/status`, { status });
  return response.data.data;
}

export async function listInvitations(
  query: Partial<InvitationListQuery>,
): Promise<Paginated<InvitationDTO>> {
  const response = await api.get<Paginated<InvitationDTO>>('/invitations', { params: query });
  return response.data;
}

export async function createInvitation(input: CreateInvitationInput): Promise<InvitationDTO> {
  const response = await api.post<Data<InvitationDTO>>('/invitations', input);
  return response.data.data;
}

export async function resendInvitation(id: string): Promise<InvitationDTO> {
  const response = await api.post<Data<InvitationDTO>>(`/invitations/${id}/resend`);
  return response.data.data;
}

export async function revokeInvitation(id: string): Promise<void> {
  await api.delete(`/invitations/${id}`);
}
