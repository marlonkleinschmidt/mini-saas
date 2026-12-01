import { INVITATION_STATUSES, type InvitationDTO, type InvitationStatus } from '@mini-saas/shared';
import { MailPlus } from 'lucide-react';
import { useState } from 'react';

import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FormField,
  Pagination,
  PageSkeleton,
  Select,
  toast,
  type TableColumn,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { formatDateTime, formatRelative } from '../../../lib/format';
import { useAuth } from '../../auth/components/auth-provider';
import { ROLE_LABELS } from '../../auth/role-labels';
import { useInvitations, useResendInvitation, useRevokeInvitation } from '../hooks/use-team';
import { INVITATION_STATUS } from '../labels';

import { GuardedButton } from './guarded-button';

/** Aba "Convites": reenviar (novo link, nova validade) e revogar convites pendentes/expirados. */
export function InvitationsTab({ onInvite }: { onInvite: () => void }) {
  const { me } = useAuth();
  const [status, setStatus] = useState<InvitationStatus | ''>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [revokeTarget, setRevokeTarget] = useState<InvitationDTO | null>(null);
  const invitations = useInvitations({ page, pageSize, ...(status && { status }) });
  const resend = useResendInvitation();
  const revoke = useRevokeInvitation();

  // §13 — admin só gerencia convites de `member`.
  const manageReason = (invitation: InvitationDTO) =>
    me?.user.role !== 'owner' && invitation.role !== 'member'
      ? 'Administradores só podem gerenciar convites de membros.'
      : null;

  function onResend(invitation: InvitationDTO) {
    resend.mutate(invitation.id, {
      onSuccess: () =>
        toast.success('Convite reenviado', `Novo link enviado para ${invitation.email}.`),
      onError: (error) => toast.error('Não foi possível reenviar', errorMessage(error)),
    });
  }

  function onRevoke() {
    if (!revokeTarget) return;
    revoke.mutate(revokeTarget.id, {
      onSuccess: () => toast.success('Convite revogado'),
      onError: (error) => toast.error('Não foi possível revogar', errorMessage(error)),
      onSettled: () => setRevokeTarget(null),
    });
  }

  const columns: TableColumn<InvitationDTO>[] = [
    {
      key: 'email',
      header: 'Email',
      cell: (invitation) => (
        <span className='font-medium break-all text-fg'>{invitation.email}</span>
      ),
    },
    {
      key: 'role',
      header: 'Papel',
      cell: (invitation) => <Badge variant='outline'>{ROLE_LABELS[invitation.role]}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (invitation) => (
        <Badge variant={INVITATION_STATUS[invitation.status].variant} dot>
          {INVITATION_STATUS[invitation.status].label}
        </Badge>
      ),
    },
    {
      key: 'expiresAt',
      header: 'Validade',
      cell: (invitation) =>
        invitation.status === 'pending' || invitation.status === 'expired' ? (
          <time dateTime={invitation.expiresAt} title={formatDateTime(invitation.expiresAt)}>
            {invitation.status === 'pending' ? 'Expira ' : 'Expirou '}
            {formatRelative(invitation.expiresAt)}
          </time>
        ) : (
          <span className='text-fg-muted'>—</span>
        ),
    },
    {
      key: 'invitedBy',
      header: 'Convidado por',
      cell: (invitation) => (
        <span className='text-white/85'>
          {invitation.invitedBy?.name ?? '—'}
          <span className='block text-xs text-fg-muted'>
            {formatDateTime(invitation.createdAt)}
          </span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      hideLabelOnCard: true,
      className: 'text-right',
      cell: (invitation) =>
        invitation.status === 'pending' || invitation.status === 'expired' ? (
          <div className='flex flex-wrap justify-end gap-2'>
            <GuardedButton
              variant='secondary'
              size='sm'
              unavailableReason={manageReason(invitation)}
              loading={resend.isPending && resend.variables === invitation.id}
              onClick={() => onResend(invitation)}
            >
              Reenviar
            </GuardedButton>
            <GuardedButton
              variant='danger'
              size='sm'
              unavailableReason={manageReason(invitation)}
              onClick={() => setRevokeTarget(invitation)}
            >
              Revogar
            </GuardedButton>
          </div>
        ) : (
          <span className='text-fg-muted'>—</span>
        ),
    },
  ];

  return (
    <div className='grid gap-5'>
      <FormField label='Status do convite' hideLabel className='sm:max-w-56'>
        <Select
          placeholder='Todos os status'
          value={status}
          options={INVITATION_STATUSES.map((value) => ({
            value,
            label: INVITATION_STATUS[value].label,
          }))}
          onChange={(event) => {
            setStatus(event.target.value as InvitationStatus | '');
            setPage(1);
          }}
        />
      </FormField>

      {invitations.isPending ? (
        <PageSkeleton rows={4} />
      ) : invitations.isError ? (
        <ErrorState
          description={invitations.error.message}
          onRetry={() => void invitations.refetch()}
          retrying={invitations.isFetching}
        />
      ) : invitations.data.data.length === 0 ? (
        <EmptyState
          icon={<MailPlus />}
          title={status ? 'Nenhum convite com este status' : 'Nenhum convite enviado'}
          description={
            status
              ? 'Escolha outro status.'
              : 'Convide pessoas para trabalhar no catálogo com você.'
          }
          action={
            status ? (
              <Button variant='secondary' onClick={() => setStatus('')}>
                Limpar filtro
              </Button>
            ) : (
              <Button onClick={onInvite}>Convidar pessoa</Button>
            )
          }
        />
      ) : (
        <div
          className={invitations.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}
        >
          <DataTable
            caption='Convites'
            columns={columns}
            rows={invitations.data.data}
            rowKey={(invitation) => invitation.id}
          />
          <Pagination
            className='mt-5'
            page={invitations.data.meta.page}
            totalPages={invitations.data.meta.totalPages}
            total={invitations.data.meta.total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}

      <ConfirmDialog
        open={revokeTarget !== null}
        onClose={() => setRevokeTarget(null)}
        onConfirm={onRevoke}
        loading={revoke.isPending}
        variant='danger'
        title='Revogar convite?'
        description={`O link enviado para ${revokeTarget?.email ?? ''} deixa de funcionar.`}
        confirmLabel='Revogar'
      />
    </div>
  );
}
