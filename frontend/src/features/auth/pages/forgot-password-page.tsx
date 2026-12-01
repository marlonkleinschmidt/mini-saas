import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@mini-saas/shared';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';

import { Alert, Button, buttonVariants, FormField, Input } from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { AuthFooter, AuthHeading, authLinkClasses } from '../components/auth-heading';
import { useForgotPassword } from '../hooks/use-auth-mutations';

import type { z } from 'zod';

type ForgotPasswordForm = z.input<typeof forgotPasswordSchema>;

/** RF-05 — a resposta é sempre genérica (não revela se o email existe). */
export function ForgotPasswordPage() {
  const forgotMutation = useForgotPassword();
  const form = useForm<ForgotPasswordForm, unknown, z.output<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await forgotMutation.mutateAsync(values);
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  if (forgotMutation.isSuccess) {
    return (
      <>
        <AuthHeading title='Verifique seu email' />
        <Alert variant='success'>{forgotMutation.data.message}</Alert>
        <p className='mt-4 text-[13.5px] leading-relaxed text-fg-muted'>
          O link de redefinição vale por 1 hora. Confira também a caixa de spam.
        </p>
        <Link to='/entrar' className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}>
          Voltar para o login
        </Link>
      </>
    );
  }

  return (
    <>
      <AuthHeading
        title='Esqueceu a senha?'
        description='Informe seu email e enviaremos um link para criar uma nova senha.'
      />
      <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-5'>
        <FormField label='Email' error={errors.email?.message} required>
          <Input type='email' autoComplete='email' autoFocus {...form.register('email')} />
        </FormField>
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
        <Button type='submit' size='lg' loading={isSubmitting} disabled={isSubmitting}>
          Enviar link
        </Button>
      </form>
      <AuthFooter>
        Lembrou a senha?{' '}
        <Link to='/entrar' className={authLinkClasses}>
          Entrar
        </Link>
      </AuthFooter>
    </>
  );
}
