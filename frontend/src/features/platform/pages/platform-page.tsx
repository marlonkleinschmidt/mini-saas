import {
  QUEUE_NAMES,
  TENANT_STATUSES,
  type PlatformTenantDTO,
  type QueueName,
  type TenantStatus,
} from '@mini-saas/shared';
import { Building2, ExternalLink, Search } from 'lucide-react';
import { useState } from 'react';

import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  PageSkeleton,
  Pagination,
  Select,
  Skeleton,
  toast,
  type TableColumn,
} from '../../../components/ui';
import { errorMessage } from '../../../lib/form';
import { formatDate, formatDateTime, formatNumber } from '../../../lib/format';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { usePlatformStats, usePlatformTenants, useUpdateTenantStatus } from '../hooks/use-platform';
import { TENANT_STATUS } from '../labels';

import type { QueueCountsDTO } from '@mini-saas/shared';

const SORT_OPTIONS = [
  { value: '-createdAt', label: 'Mais recentes' },
  { value: 'createdAt', label: 'Mais antigas' },
  { value: 'name', label: 'Nome (A–Z)' },
  { value: '-name', label: 'Nome (Z–A)' },
];

const QUEUE_LABELS: Record<QueueName, string> = {
  ai: 'IA (chat e resumos)',
  email: 'Emails',
  reports: 'Relatórios',
  imports: 'Importações',
  maintenance: 'Manutenção',
};

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <Card variant='surface' className='p-5'>
      <p className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>{label}</p>
      <p className='mt-2 text-[26px] font-bold tracking-[-0.03em] text-fg tabular-nums'>
        {formatNumber(value)}
      </p>
      {hint && <p className='mt-1 text-xs text-fg-muted'>{hint}</p>}
    </Card>
  );
}

type QueueRow = QueueCountsDTO & { name: QueueName };

const QUEUE_COUNT_COLUMNS = [
  { key: 'waiting', header: 'Aguardando' },
  { key: 'active', header: 'Em execução' },
  { key: 'delayed', header: 'Agendados' },
  { key: 'failed', header: 'Falhas' },
] as const;

const queueColumns: TableColumn<QueueRow>[] = [
  { key: 'name', header: 'Fila', cell: (row) => QUEUE_LABELS[row.name] },
  ...QUEUE_COUNT_COLUMNS.map(({ key, header }) => ({
    key,
    header,
    className: 'tabular-nums',
    cell: (row: QueueRow) => (
      <span className={key === 'failed' && row.failed > 0 ? 'text-danger' : undefined}>
        {formatNumber(row[key])}
      </span>
    ),
  })),
];

/** §14.13 — totais da plataforma e jobs por fila. */
function PlatformStats() {
  const stats = usePlatformStats();

  if (stats.isPending) {
    return (
      <div className='grid gap-4 sm:grid-cols-3'>
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className='h-[104px] rounded-2xl' />
        ))}
      </div>
    );
  }
  if (stats.isError) {
    return (
      <ErrorState
        description={stats.error.message}
        onRetry={() => void stats.refetch()}
        retrying={stats.isFetching}
      />
    );
  }

  const { tenants, users, products, queues } = stats.data;
  return (
    <div className='grid gap-4'>
      <div className='grid gap-4 sm:grid-cols-3'>
        <Stat
          label='Empresas'
          value={tenants.total}
          hint={`${formatNumber(tenants.active)} ativas · ${formatNumber(tenants.suspended)} suspensas`}
        />
        <Stat label='Usuários' value={users} hint='Em todas as empresas' />
        <Stat label='Produtos' value={products} hint='Em todas as empresas' />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Filas</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            caption='Jobs por fila'
            columns={queueColumns}
            rows={QUEUE_NAMES.map((name) => ({ name, ...queues[name] }))}
            rowKey={(row) => row.name}
            renderCard={(row) => (
              <div className='grid gap-2.5'>
                <p className='font-medium text-fg'>{QUEUE_LABELS[row.name]}</p>
                <dl className='grid grid-cols-4 gap-2 text-center'>
                  {QUEUE_COUNT_COLUMNS.map(({ key, header }) => (
                    <div key={key}>
                      <dt className='text-[11px] text-fg-muted'>{header}</dt>
                      <dd
                        className={
                          key === 'failed' && row.failed > 0
                            ? 'text-danger tabular-nums'
                            : 'text-fg tabular-nums'
                        }
                      >
                        {formatNumber(row[key])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          />
        </CardContent>
      </Card>
    </div>
  );
}

interface StatusChange {
  tenant: PlatformTenantDTO;
  status: TenantStatus;
}

/** §21.3 — Plataforma: empresas com contagens, suspender/reativar e link para o monitor de filas. */
export function PlatformPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TenantStatus | ''>('');
  const [sort, setSort] = useState('-createdAt');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const q = useDebouncedValue(search.trim());
  const updateStatus = useUpdateTenantStatus();

  const tenants = usePlatformTenants({
    page,
    pageSize,
    sort,
    ...(q && { q }),
    ...(status && { status }),
  });
  const hasFilters = Boolean(q || status);

  function confirmStatus() {
    if (!statusChange) return;
    const { tenant, status: next } = statusChange;
    updateStatus.mutate(
      { id: tenant.id, status: next },
      {
        onSuccess: () => {
          toast.success(
            next === 'suspended' ? 'Empresa suspensa' : 'Empresa reativada',
            tenant.name,
          );
          setStatusChange(null);
        },
        onError: (error) => {
          toast.error('Não foi possível alterar o status', errorMessage(error));
          setStatusChange(null);
        },
      },
    );
  }

  const columns: TableColumn<PlatformTenantDTO>[] = [
    {
      key: 'tenant',
      header: 'Empresa',
      hideLabelOnCard: true,
      cell: (tenant) => (
        <div className='min-w-0 text-left'>
          <p className='truncate font-medium text-fg'>{tenant.name}</p>
          <p className='truncate text-xs text-fg-muted'>{tenant.slug}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (tenant) => (
        <Badge
          variant={TENANT_STATUS[tenant.status].variant}
          dot
          title={tenant.suspendedAt ? `Desde ${formatDateTime(tenant.suspendedAt)}` : undefined}
        >
          {TENANT_STATUS[tenant.status].label}
        </Badge>
      ),
    },
    {
      key: 'usersCount',
      header: 'Usuários',
      className: 'tabular-nums',
      cell: (tenant) => formatNumber(tenant.usersCount),
    },
    {
      key: 'productsCount',
      header: 'Produtos',
      className: 'tabular-nums',
      cell: (tenant) => formatNumber(tenant.productsCount),
    },
    {
      key: 'createdAt',
      header: 'Criada em',
      cell: (tenant) => (
        <time dateTime={tenant.createdAt} title={formatDateTime(tenant.createdAt)}>
          {formatDate(tenant.createdAt)}
        </time>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      hideLabelOnCard: true,
      className: 'text-right',
      cell: (tenant) => (
        <div className='flex justify-end'>
          <Button
            variant={tenant.status === 'active' ? 'danger' : 'secondary'}
            size='sm'
            onClick={() =>
              setStatusChange({
                tenant,
                status: tenant.status === 'active' ? 'suspended' : 'active',
              })
            }
          >
            {tenant.status === 'active' ? 'Suspender' : 'Reativar'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Plataforma'
        title='Empresas'
        description='Acompanhe as empresas cadastradas e controle o acesso de cada uma.'
        actions={
          // O Bull Board não é rota do SPA: abre em nova aba (§21.3).
          <a
            href='/admin/queues'
            target='_blank'
            rel='noopener noreferrer'
            className={buttonVariants({ variant: 'secondary' })}
          >
            <ExternalLink className='size-4' aria-hidden />
            Abrir monitor de filas
            <span className='sr-only'>(abre em nova aba)</span>
          </a>
        }
      />

      <PlatformStats />

      <section aria-labelledby='empresas-titulo' className='grid gap-5'>
        <h2 id='empresas-titulo' className='sr-only'>
          Lista de empresas
        </h2>
        <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]'>
          <FormField label='Buscar por nome ou identificador' hideLabel>
            <Input
              type='search'
              placeholder='Buscar por nome ou identificador'
              value={search}
              maxLength={100}
              leadingIcon={<Search />}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </FormField>
          <FormField label='Status' hideLabel>
            <Select
              placeholder='Todos os status'
              value={status}
              options={TENANT_STATUSES.map((value) => ({
                value,
                label: TENANT_STATUS[value].label,
              }))}
              onChange={(event) => {
                setStatus(event.target.value as TenantStatus | '');
                setPage(1);
              }}
            />
          </FormField>
          <FormField label='Ordenação' hideLabel>
            <Select
              value={sort}
              options={SORT_OPTIONS}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
            />
          </FormField>
        </div>

        {tenants.isPending ? (
          <PageSkeleton rows={5} />
        ) : tenants.isError ? (
          <ErrorState
            description={tenants.error.message}
            onRetry={() => void tenants.refetch()}
            retrying={tenants.isFetching}
          />
        ) : tenants.data.data.length === 0 ? (
          <EmptyState
            icon={<Building2 />}
            title={hasFilters ? 'Nenhuma empresa encontrada' : 'Nenhuma empresa cadastrada'}
            description={
              hasFilters
                ? 'Ajuste a busca ou os filtros.'
                : 'As empresas aparecem aqui assim que se cadastrarem.'
            }
            action={
              hasFilters && (
                <Button
                  variant='secondary'
                  onClick={() => {
                    setSearch('');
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
          <div className={tenants.isPlaceholderData ? 'opacity-70 transition-opacity' : undefined}>
            <DataTable
              caption='Empresas da plataforma'
              columns={columns}
              rows={tenants.data.data}
              rowKey={(tenant) => tenant.id}
            />
            <Pagination
              className='mt-5'
              page={tenants.data.meta.page}
              totalPages={tenants.data.meta.totalPages}
              total={tenants.data.meta.total}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        )}
      </section>

      <ConfirmDialog
        open={statusChange !== null}
        onClose={() => setStatusChange(null)}
        onConfirm={confirmStatus}
        loading={updateStatus.isPending}
        variant={statusChange?.status === 'suspended' ? 'danger' : 'primary'}
        title={statusChange?.status === 'suspended' ? 'Suspender empresa?' : 'Reativar empresa?'}
        description={
          statusChange?.status === 'suspended'
            ? `Ninguém da empresa ${statusChange.tenant.name} consegue entrar, e todas as sessões abertas são encerradas na hora.`
            : `A equipe da empresa ${statusChange?.tenant.name ?? ''} volta a poder entrar. Quem estava conectado precisa entrar de novo.`
        }
        confirmLabel={statusChange?.status === 'suspended' ? 'Suspender' : 'Reativar'}
      />
    </div>
  );
}
