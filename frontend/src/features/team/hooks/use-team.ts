import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { teamKeys } from '../api/keys';
import {
  createInvitation,
  listInvitations,
  listUsers,
  resendInvitation,
  revokeInvitation,
  updateUserRole,
  updateUserStatus,
} from '../api/team';

import type { InvitationListQuery, TenantRole, UserListQuery, UserStatus } from '@mini-saas/shared';

export function useUsers(query: Partial<UserListQuery>) {
  return useQuery({
    queryKey: teamKeys.userList(query),
    queryFn: () => listUsers(query),
    placeholderData: keepPreviousData,
  });
}

export function useInvitations(query: Partial<InvitationListQuery>) {
  return useQuery({
    queryKey: teamKeys.invitationList(query),
    queryFn: () => listInvitations(query),
    placeholderData: keepPreviousData,
  });
}

export function useUpdateUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: TenantRole }) => updateUserRole(id, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.users() }),
  });
}

export function useUpdateUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus }) =>
      updateUserStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.users() }),
  });
}

export function useCreateInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createInvitation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.invitations() }),
  });
}

export function useResendInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resendInvitation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.invitations() }),
  });
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: revokeInvitation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: teamKeys.invitations() }),
  });
}
