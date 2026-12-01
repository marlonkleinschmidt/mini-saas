import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@mini-saas/shared';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';

import { Alert, Button, FormField, Input, PasswordInput } from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { AuthFooter, AuthHeading, authLinkClasses } from '../components/auth-heading';
import { useLogin } from '../hooks/use-auth-mutations';
import { isServerPath, safeNextPath } from '../redirect';

import type { z } from 'zod';

type LoginForm = z.input<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const loginMutation = useLogin();
  const form = useForm<LoginForm, unknown, z.output<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await loginMutation.mutateAsync(values);
      const next = safeNextPath(searchParams.get('next'));
      if (isServerPath(next)) window.location.replace(next);
      else await navigate(next, { replace: true });
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <>
      <AuthHeading title='Entrar' description='Acesse o catálogo da sua empresa.' />
      <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-5'>
        <FormField label='Email' error={errors.email?.message} required>
          <Input type='email' autoComplete='email' autoFocus {...form.register('email')} />
        </FormField>
        <FormField label='Senha' error={errors.password?.message} required>
          <PasswordInput autoComplete='current-password' {...form.register('password')} />
        </FormField>
        <div className='-mt-2 flex justify-end'>
          <Link to='/esqueci-senha' className={`text-[13px] ${authLinkClasses}`}>
            Esqueci minha senha
          </Link>
        </div>
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
        <Button type='submit' size='lg' loading={isSubmitting} disabled={isSubmitting}>
          Entrar
        </Button>
      </form>
      <AuthFooter>
        Ainda não tem conta?{' '}
        <Link to='/cadastro' className={authLinkClasses}>
          Cadastre sua empresa
        </Link>
      </AuthFooter>
    </>
  );
}
