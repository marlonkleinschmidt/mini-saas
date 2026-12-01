import { zodResolver } from '@hookform/resolvers/zod';
import { oneTimeTokenSchema, resetPasswordSchema } from '@mini-saas/shared';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import {
  Alert,
  Button,
  buttonVariants,
  FormField,
  PasswordInput,
  toast,
} from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { AuthFooter, AuthHeading, authLinkClasses } from '../components/auth-heading';
import { PasswordStrength } from '../components/password-strength';
import { useResetPassword } from '../hooks/use-auth-mutations';

import type { z } from 'zod';

type ResetPasswordForm = z.input<typeof resetPasswordSchema>;

/** Link do email com `?token=` inválido ou ausente. */
function InvalidLink({ title, description }: { title: string; description: string }) {
  return (
    <>
      <AuthHeading title={title} />
      <Alert>{description}</Alert>
      <Link
        to='/esqueci-senha'
        className={buttonVariants({ variant: 'secondary', size: 'lg', className: 'mt-6 w-full' })}
      >
        Pedir um novo link
      </Link>
      <AuthFooter>
        <Link to='/entrar' className={authLinkClasses}>
          Voltar para o login
        </Link>
      </AuthFooter>
    </>
  );
}

/** RF-05 — token de uso único; redefinir encerra as sessões abertas. */
export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const strengthId = useId();
  const resetMutation = useResetPassword();
  const form = useForm<ResetPasswordForm, unknown, z.output<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const newPassword = useWatch({ control: form.control, name: 'newPassword' });

  if (!oneTimeTokenSchema.safeParse(token).success) {
    return (
      <InvalidLink
        title='Link inválido'
        description='Este link de redefinição é inválido ou expirou. Peça um novo link.'
      />
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await resetMutation.mutateAsync(values);
      toast.success('Senha redefinida', 'Entre com a nova senha.');
      await navigate('/entrar', { replace: true });
    } catch (error) {
      applyApiErrors(form, error, { hiddenFields: ['token'] });
    }
  });

  return (
    <>
      <AuthHeading title='Nova senha' description='Escolha uma nova senha para a sua conta.' />
      <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-5'>
        <FormField label='Nova senha' error={errors.newPassword?.message} required>
          <PasswordInput
            autoComplete='new-password'
            autoFocus
            aria-describedby={strengthId}
            {...form.register('newPassword')}
          />
        </FormField>
        <PasswordStrength id={strengthId} password={newPassword} />
        {errors.root?.server && (
          <Alert>
            {errors.root.server.message}{' '}
            <Link to='/esqueci-senha' className={authLinkClasses}>
              Pedir um novo link
            </Link>
          </Alert>
        )}
        <Button type='submit' size='lg' loading={isSubmitting} disabled={isSubmitting}>
          Salvar nova senha
        </Button>
      </form>
      <AuthFooter>
        <Link to='/entrar' className={authLinkClasses}>
          Voltar para o login
        </Link>
      </AuthFooter>
    </>
  );
}
