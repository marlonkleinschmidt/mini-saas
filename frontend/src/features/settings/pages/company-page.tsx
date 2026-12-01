import { zodResolver } from '@hookform/resolvers/zod';
import { updateTenantSchema } from '@mini-saas/shared';
import { useForm } from 'react-hook-form';

import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ErrorState,
  FormField,
  Input,
  PageHeader,
  PageSkeleton,
  toast,
} from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { formatNumber } from '../../../lib/format';
import { useAuth } from '../../auth/components/auth-provider';
import { SettingsNav } from '../components/settings-nav';
import { useTenant, useUpdateTenant } from '../hooks/use-tenant';

import type { TenantDetailsDTO } from '@mini-saas/shared';
import type { z } from 'zod';

function CompanyForm({ tenant, canEdit }: { tenant: TenantDetailsDTO; canEdit: boolean }) {
  const updateTenant = useUpdateTenant();
  const form = useForm<
    z.input<typeof updateTenantSchema>,
    unknown,
    z.output<typeof updateTenantSchema>
  >({
    resolver: zodResolver(updateTenantSchema),
    defaultValues: { name: tenant.name },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const updated = await updateTenant.mutateAsync(values);
      form.reset({ name: updated.name });
      toast.success('Dados da empresa atualizados');
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <Card>
      <form noValidate onSubmit={(event) => void onSubmit(event)}>
        <CardHeader>
          <div>
            <CardTitle>Dados da empresa</CardTitle>
            <CardDescription>
              {canEdit
                ? 'O nome aparece para a equipe e nos emails enviados.'
                : 'Somente o proprietário pode alterar os dados da empresa.'}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className='grid gap-5 sm:grid-cols-2'>
          <FormField label='Nome da empresa' error={errors.name?.message} required={canEdit}>
            <Input autoComplete='organization' readOnly={!canEdit} {...form.register('name')} />
          </FormField>
          <FormField label='Identificador' hint='Gerado no cadastro; não pode ser alterado.'>
            <Input value={tenant.slug} readOnly />
          </FormField>
          {errors.root?.server && (
            <Alert className='sm:col-span-2'>{errors.root.server.message}</Alert>
          )}
        </CardContent>
        {canEdit && (
          <CardFooter>
            <Button type='submit' loading={isSubmitting} disabled={isSubmitting || !isDirty}>
              Salvar
            </Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card variant='surface' className='p-5'>
      <p className='text-[11px] font-semibold tracking-[0.22em] text-white/60 uppercase'>{label}</p>
      <p className='mt-2 text-[26px] font-bold tracking-[-0.03em] text-fg tabular-nums'>
        {formatNumber(value)}
      </p>
    </Card>
  );
}

/** §21.1 — /configuracoes/empresa: owner edita (RF-08); os demais papéis só leem. */
export function CompanyPage() {
  const { can } = useAuth();
  const tenant = useTenant();

  return (
    <div className='grid gap-8'>
      <PageHeader eyebrow='Configurações' title='Empresa' />
      <SettingsNav />
      {tenant.isPending ? (
        <PageSkeleton rows={3} />
      ) : tenant.isError ? (
        <ErrorState
          description={tenant.error.message}
          onRetry={() => void tenant.refetch()}
          retrying={tenant.isFetching}
        />
      ) : (
        <>
          <CompanyForm tenant={tenant.data} canEdit={can('tenant:update')} />
          <div className='grid gap-4 sm:grid-cols-2'>
            <Stat label='Usuários' value={tenant.data.stats.users} />
            <Stat label='Produtos' value={tenant.data.stats.products} />
          </div>
        </>
      )}
    </div>
  );
}
