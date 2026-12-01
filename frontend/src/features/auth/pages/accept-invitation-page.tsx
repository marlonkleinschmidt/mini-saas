import { zodResolver } from '@hookform/resolvers/zod';
import { acceptInvitationSchema, oneTimeTokenSchema } from '@mini-saas/shared';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import {
  Alert,
  Badge,
  Button,
  buttonVariants,
  ErrorState,
  FormField,
  Input,
  PasswordInput,
  Skeleton,
  toast,
} from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import { applyApiErrors } from '../../../lib/form';
import { formatDateTime } from '../../../lib/format';
import { AuthHeading } from '../components/auth-heading';
import { PasswordStrength } from '../components/password-strength';
import { useAcceptInvitation, useInvitationPreview } from '../hooks/use-auth-mutations';
import { ROLE_LABELS } from '../role-labels';

import type { InvitationPreviewDTO } from '@mini-saas/shared';
import type { z } from 'zod';

type AcceptInvitationValues = z.input<typeof acceptInvitationSchema>;

function InvalidInvitation() {
  return (
    <>
      <AuthHeading title='Convite indisponível' />
      <Alert>
        Este convite é inválido, expirou ou já foi usado. Peça um novo convite a quem administra a
        sua empresa.
      </Alert>
      <Link
        to='/entrar'
        className={buttonVariants({ variant: 'secondary', size: 'lg', className: 'mt-6 w-full' })}
      >
        Ir para o login
      </Link>
    </>
  );
}

function AcceptInvitationForm({
  token,
  invitation,
}: {
  token: string;
  invitation: InvitationPreviewDTO;
}) {
  const navigate = useNavigate();
  const strengthId = useId();
  const acceptMutation = useAcceptInvitation();
  const form = useForm<AcceptInvitationValues, unknown, z.output<typeof acceptInvitationSchema>>({
    resolver: zodResolver(acceptInvitationSchema),
    defaultValues: { token, name: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: 'password' });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await acceptMutation.mutateAsync(values);
      toast.success('Convite aceito', `Boas-vindas à ${invitation.tenantName}!`);
      await navigate('/produtos', { replace: true });
    } catch (error) {
      applyApiErrors(form, error, { hiddenFields: ['token'] });
    }
  });

  return (
    <>
      <AuthHeading
        title={`Entrar na ${invitation.tenantName}`}
        description='Você foi convidado para a equipe. Crie seu acesso para continuar.'
      />
      <dl className='mb-6 grid gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-[13.5px]'>
        <div className='flex items-center justify-between gap-4'>
          <dt className='text-fg-muted'>Papel</dt>
          <dd>
            <Badge variant='brand'>{ROLE_LABELS[invitation.role]}</Badge>
          </dd>
        </div>
        <div className='flex items-center justify-between gap-4'>
          <dt className='text-fg-muted'>Válido até</dt>
          <dd className='text-white/85'>{formatDateTime(invitation.expiresAt)}</dd>
        </div>
      </dl>
      <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-5'>
        <FormField label='Email' hint='O email do convite é o seu login.'>
          <Input type='email' value={invitation.email} readOnly autoComplete='username' />
        </FormField>
        <FormField label='Seu nome' error={errors.name?.message} required>
          <Input autoComplete='name' autoFocus {...form.register('name')} />
        </FormField>
        <FormField label='Senha' error={errors.password?.message} required>
          <PasswordInput
            autoComplete='new-password'
            aria-describedby={strengthId}
            {...form.register('password')}
          />
        </FormField>
        <PasswordStrength id={strengthId} password={password} />
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
        <Button type='submit' size='lg' loading={isSubmitting} disabled={isSubmitting}>
          Aceitar convite
        </Button>
      </form>
    </>
  );
}

/** §14.4 — prévia pública do convite (empresa e papel) e aceite: cria o usuário e já entra. */
export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const rawToken = searchParams.get('token') ?? '';
  const token = oneTimeTokenSchema.safeParse(rawToken).success ? rawToken : null;
  const preview = useInvitationPreview(token);

  if (!token) return <InvalidInvitation />;
  if (preview.isPending) {
    return (
      <div role='status' aria-label='Carregando convite' className='grid gap-4'>
        <Skeleton className='h-7 w-56' />
        <Skeleton className='h-20 w-full rounded-2xl' />
        <Skeleton className='h-11 w-full' />
        <Skeleton className='h-11 w-full' />
      </div>
    );
  }
  if (preview.isError) {
    if (preview.error instanceof ApiError && preview.error.status === 404) {
      return <InvalidInvitation />;
    }
    return (
      <ErrorState
        description={preview.error.message}
        onRetry={() => void preview.refetch()}
        retrying={preview.isFetching}
        className='border-none bg-transparent px-0 py-4'
      />
    );
  }
  return <AcceptInvitationForm token={token} invitation={preview.data} />;
}
