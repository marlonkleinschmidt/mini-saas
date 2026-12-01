import { TENANT_ROLES, USER_STATUSES, type TenantRole, type UserDTO } from '@mini-saas/shared';
import { Search, Users } from 'lucide-react';
import { useState } from 'react';

import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Pagination,
  PageSkeleton,
  Select,
  toast,
  type TableColumn,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { formatDateTime, formatRelative } from '../../../lib/format';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { useAuth } from '../../auth/components/auth-provider';
import { ROLE_LABELS } from '../../auth/role-labels';
import { useUpdateUserRole, useUpdateUserStatus, useUsers } from '../hooks/use-team';
import { USER_STATUS } from '../labels';

import { GuardedButton } from './guarded-button';

import type { UserStatus } from '@mini-saas/shared';

function ChangeRoleDialog({ user, onClose }: { user: UserDTO | null; onClose: () => void }) {
  const [role, setRole] = useState<TenantRole | ''>('');
  const updateRole = useUpdateUserRole();
  const selected = role || user?.role || 'member';

  function close() {
    setRole('');
    onClose();
  }

  function submit() {
    if (!user) return;
    updateRole.mutate(
      { id: user.id, role: selected },
      {
        onSuccess: (updated) => {
          toast.success('Papel alterado', `${updated.name} agora é ${ROLE_LABELS[selected]}.`);
          close();
        },
        onError: (error) => toast.error('Não foi possível alterar o papel', errorMessage(error)),
      },
    );
  }

  return (
    <Dialog
      open={user !== null}
      onClose={close}
      title='Alterar papel'
      description={user ? `Escolha o novo papel de ${user.name}.` : undefined}
      size='sm'
      footer={
        <>
          <Button variant='secondary' onClick={close} disabled={updateRole.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={updateRole.isPending}
            disabled={updateRole.isPending || selected === user?.role}
          >
            Salvar
          </Button>
        </>
      }
    >
      <FormField
        label='Papel'
        hint='Proprietários gerenciam a empresa, a equipe e os papéis. A empresa precisa de ao menos um proprietário ativo.'
      >
        <Select
          value={selected}
          onChange={(event) => setRole(event.target.value as TenantRole)}
          options={TENANT_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }))}
        />
      </FormField>
    </Dialog>
  );
}

interface StatusChange {
  user: UserDTO;
  status: UserStatus;
}

/** Aba "Membros": lista com busca/filtros, alterar papel (owner) e desativar/reativar (§13). */
export function MembersTab() {
  const { me, can } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<TenantRole | ''>('');
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [roleTarget, setRoleTarget] = useState<UserDTO | null>(null);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const q = useDebouncedValue(search.trim());
  const updateStatus = useUpdateUserStatus();

  const query = {
    page,
    pageSize,
    ...(q && { q }),
    ...(role && { role }),
    ...(status && { status }),
  };
  const users = useUsers(query);
  const hasFilters = Boolean(q || role || status);

  const canChangeRole = can('users:update_role');
  const canChangeStatus = can('users:disable');
  const isOwner = me?.user.role === 'owner';

  function statusReason(user: UserDTO): string | null {
    if (user.id === me?.user.id) return 'Você não pode desativar a própria conta.';
    if (!isOwner && user.role !== 'member') return 'Administradores só podem gerenciar membros.';
    return null;
  }

  function confirmStatus() {
    if (!statusChange) return;
    const { user, status: next } = statusChange;
    updateStatus.mutate(
      { id: user.id, status: next },
      {
        onSuccess: () => {
          toast.success(next === 'disabled' ? 'Usuário desativado' : 'Usuário reativado');
          setStatusChange(null);
        },
        onError: (error) => {
          toast.error('Não foi possível alterar o status', errorMessage(error));
          setStatusChange(null);
        },
      },
    );
  }

  const columns: TableColumn<UserDTO>[] = [
    {
      key: 'user',
      header: 'Usuário',
      hideLabelOnCard: true,
      cell: (user) => (
        <div className='flex min-w-0 items-center gap-3 text-left'>
          <Avatar name={user.name} size='sm' />
          <div className='min-w-0'>
            <p className='truncate font-medium text-fg'>
              {user.name}
              {user.id === me?.user.id && <span className='ml-1.5 text-fg-muted'>(você)</span>}
            </p>
            <p className='truncate text-xs text-fg-muted'>{user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Papel',
      cell: (user) => (user.role ? <Badge variant='outline'>{ROLE_LABELS[user.role]}</Badge> : '—'),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (user) => (
        <Badge variant={USER_STATUS[user.status].variant} dot>
          {USER_STATUS[user.status].label}
        </Badge>
      ),
    },
    {
      key: 'lastLoginAt',
      header: 'Último acesso',
      cell: (user) =>
        user.lastLoginAt ? (
          <time dateTime={user.lastLoginAt} title={formatDateTime(user.lastLoginAt)}>
            {formatRelative(user.lastLoginAt)}
          </time>
        ) : (
          <span className='text-fg-muted'>Nunca</span>
        ),
    },
    ...(canChangeRole || canChangeStatus
      ? [
          {
            key: 'actions',
            header: 'Ações',
            hideLabelOnCard: true,
            className: 'text-right',
            cell: (user: UserDTO) => (
              <div className='flex flex-wrap justify-end gap-2'>
                {canChangeRole && (
                  <GuardedButton
                    variant='secondary'
                    size='sm'
                    unavailableReason={
                      user.id === me?.user.id ? 'Você não pode alterar o próprio papel.' : null
                    }
                    onClick={() => setRoleTarget(user)}
                  >
                    Alterar papel
                  </GuardedButton>
                )}
                {canChangeStatus && (
                  <GuardedButton
                    variant={user.status === 'active' ? 'danger' : 'secondary'}
                    size='sm'
                    unavailableReason={statusReason(user)}
                    onClick={() =>
                      setStatusChange({
                        user,
                        status: user.status === 'active' ? 'disabled' : 'active',
                      })
                    }
                  >
                    {user.status === 'active' ? 'Desativar' : 'Reativar'}
                  </GuardedButton>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className='grid gap-5'>
      <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]'>
        <FormField label='Buscar por nome ou email' hideLabel>
          <Input
            type='search'
            placeholder='Buscar por nome ou email'
            value={search}
            maxLength={100}
            leadingIcon={<Search />}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </FormField>
        <FormField label='Papel' hideLabel>
          <Select
            placeholder='Todos os papéis'
            value={role}
            options={TENANT_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }))}
            onChange={(event) => {
              setRole(event.target.value as TenantRole | '');
              setPage(1);
            }}
          />
        </FormField>
        <FormField label='Status' hideLabel>
          <Select
            placeholder='Todos os status'
            value={status}
            options={USER_STATUSES.map((value) => ({ value, label: USER_STATUS[value].label }))}
            onChange={(event) => {
              setStatus(event.target.value as UserStatus | '');
              setPage(1);
            }}
          />
        </FormField>
      </div>

      {users.isPending ? (
        <PageSkeleton rows={5} />
      ) : users.isError ? (
        <ErrorState
          description={users.error.message}
          onRetry={() => void users.refetch()}
          retrying={users.isFetching}
        />
      ) : users.data.data.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={hasFilters ? 'Nenhum usuário encontrado' : 'Nenhum usuário'}
          description={hasFilters ? 'Ajuste a busca ou os filtros.' : undefined}
          action={
            hasFilters && (
              <Button
                variant='secondary'
                onClick={() => {
                  setSearch('');
                  setRole('');
                  setStatus('');
                  setPage(1);
                }}
              >
                Limpar filtros
              </Button>
            )
          }
        />
      ) : (
        <div className={users.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}>
          <DataTable
            caption='Membros da equipe'
            columns={columns}
            rows={users.data.data}
            rowKey={(user) => user.id}
          />
          <Pagination
            className='mt-5'
            page={users.data.meta.page}
            totalPages={users.data.meta.totalPages}
            total={users.data.meta.total}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}

      <ChangeRoleDialog user={roleTarget} onClose={() => setRoleTarget(null)} />
      <ConfirmDialog
        open={statusChange !== null}
        onClose={() => setStatusChange(null)}
        onConfirm={confirmStatus}
        loading={updateStatus.isPending}
        variant={statusChange?.status === 'disabled' ? 'danger' : 'primary'}
        title={statusChange?.status === 'disabled' ? 'Desativar usuário?' : 'Reativar usuário?'}
        description={
          statusChange?.status === 'disabled'
            ? `${statusChange.user.name} perde o acesso imediatamente e todas as sessões são encerradas.`
            : `${statusChange?.user.name ?? ''} volta a ter acesso à empresa.`
        }
        confirmLabel={statusChange?.status === 'disabled' ? 'Desativar' : 'Reativar'}
      />
    </div>
  );
}
