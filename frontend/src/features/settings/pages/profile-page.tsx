import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema, updateProfileSchema } from '@mini-saas/shared';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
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
  ConfirmDialog,
  FormField,
  Input,
  PageHeader,
  PasswordInput,
  toast,
} from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { formatDateTime } from '../../../lib/format';
import { useAuth } from '../../auth/components/auth-provider';
import { useChangePassword, useUpdateProfile } from '../../auth/hooks/use-auth-mutations';
import { useSignOut } from '../../auth/hooks/use-sign-out';
import { SettingsNav } from '../components/settings-nav';

import type { UserDTO } from '@mini-saas/shared';
import type { z } from 'zod';

function ProfileCard({ user }: { user: UserDTO }) {
  const updateProfile = useUpdateProfile();
  const form = useForm<
    z.input<typeof updateProfileSchema>,
    unknown,
    z.output<typeof updateProfileSchema>
  >({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: { name: user.name },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const updated = await updateProfile.mutateAsync(values);
      form.reset({ name: updated.name });
      toast.success('Perfil atualizado');
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <Card>
      <form noValidate onSubmit={(event) => void onSubmit(event)}>
        <CardHeader>
          <div>
            <CardTitle>Dados pessoais</CardTitle>
            <CardDescription>
              Seu nome aparece para a equipe e nas ações que você faz.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className='grid gap-5 sm:grid-cols-2'>
          <FormField label='Nome' error={errors.name?.message} required>
            <Input autoComplete='name' {...form.register('name')} />
          </FormField>
          <FormField label='Email' hint='O email é o seu login e não pode ser alterado.'>
            <Input type='email' value={user.email} readOnly />
          </FormField>
          {user.lastLoginAt && (
            <p className='text-xs text-fg-muted sm:col-span-2'>
              Último acesso em {formatDateTime(user.lastLoginAt)}.
            </p>
          )}
          {errors.root?.server && (
            <Alert className='sm:col-span-2'>{errors.root.server.message}</Alert>
          )}
        </CardContent>
        <CardFooter>
          <Button type='submit' loading={isSubmitting} disabled={isSubmitting || !isDirty}>
            Salvar
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

const emptyPasswords = { currentPassword: '', newPassword: '' };

/** RF-07 — exige a senha atual; o backend revoga as outras sessões. */
function PasswordCard() {
  const changePassword = useChangePassword();
  const form = useForm<
    z.input<typeof changePasswordSchema>,
    unknown,
    z.output<typeof changePasswordSchema>
  >({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: emptyPasswords,
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(values);
      form.reset(emptyPasswords);
      toast.success('Senha alterada', 'As sessões em outros dispositivos foram encerradas.');
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <Card>
      <form noValidate onSubmit={(event) => void onSubmit(event)}>
        <CardHeader>
          <div>
            <CardTitle>Senha</CardTitle>
            <CardDescription>
              Ao trocar a senha, as sessões em outros dispositivos são encerradas.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className='grid gap-5 sm:grid-cols-2'>
          <FormField label='Senha atual' error={errors.currentPassword?.message} required>
            <PasswordInput autoComplete='current-password' {...form.register('currentPassword')} />
          </FormField>
          <FormField
            label='Nova senha'
            error={errors.newPassword?.message}
            hint='Ao menos 8 caracteres, com letras e números.'
            required
          >
            <PasswordInput autoComplete='new-password' {...form.register('newPassword')} />
          </FormField>
          {errors.root?.server && (
            <Alert className='sm:col-span-2'>{errors.root.server.message}</Alert>
          )}
        </CardContent>
        <CardFooter>
          <Button type='submit' loading={isSubmitting} disabled={isSubmitting}>
            Alterar senha
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function SessionsCard() {
  const [confirming, setConfirming] = useState(false);
  const { signOutEverywhere, isSigningOutEverywhere } = useSignOut();
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Sessões</CardTitle>
          <CardDescription>
            Encerra o acesso em todos os dispositivos, inclusive neste. Você precisará entrar de
            novo.
          </CardDescription>
        </div>
      </CardHeader>
      <CardFooter className='mt-5'>
        <Button variant='danger' onClick={() => setConfirming(true)}>
          <LogOut className='size-4' />
          Sair de todos os dispositivos
        </Button>
      </CardFooter>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => signOutEverywhere({ onSettled: () => setConfirming(false) })}
        title='Sair de todos os dispositivos?'
        description='Todas as sessões abertas, inclusive esta, serão encerradas.'
        confirmLabel='Sair de todos'
        variant='danger'
        loading={isSigningOutEverywhere}
      />
    </Card>
  );
}

/** §21.1 — /configuracoes/perfil: nome, senha e sair de todos os dispositivos (RF-04, RF-07). */
export function ProfilePage() {
  const { me } = useAuth();
  if (!me) return null;
  return (
    <div className='grid gap-8'>
      <PageHeader eyebrow='Configurações' title='Meu perfil' />
      <SettingsNav />
      <ProfileCard user={me.user} />
      <PasswordCard />
      <SessionsCard />
    </div>
  );
}
