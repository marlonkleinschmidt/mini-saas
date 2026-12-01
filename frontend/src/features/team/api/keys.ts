import type { InvitationListQuery, UserListQuery } from '@mini-saas/shared';

// Query keys da equipe (§21.4).
export const teamKeys = {
  all: ['team'] as const,
  users: () => [...teamKeys.all, 'users'] as const,
  userList: (query: Partial<UserListQuery>) => [...teamKeys.users(), query] as const,
  invitations: () => [...teamKeys.all, 'invitations'] as const,
  invitationList: (query: Partial<InvitationListQuery>) =>
    [...teamKeys.invitations(), query] as const,
};
