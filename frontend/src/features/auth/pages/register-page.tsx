import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@mini-saas/shared';
import { useId } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';

import { Alert, Button, FormField, Input, PasswordInput, toast } from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { AuthFooter, AuthHeading, authLinkClasses } from '../components/auth-heading';
import { PasswordStrength } from '../components/password-strength';
import { useRegister } from '../hooks/use-auth-mutations';

import type { z } from 'zod';

type RegisterForm = z.input<typeof registerSchema>;

/** RF-01 / D-05 — cria a empresa + usuário owner e já entra. */
export function RegisterPage() {
  const navigate = useNavigate();
  const strengthId = useId();
  const registerMutation = useRegister();
  const form = useForm<RegisterForm, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { companyName: '', name: '', email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const password = useWatch({ control: form.control, name: 'password' });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const session = await registerMutation.mutateAsync(values);
      toast.success('Empresa criada', `Boas-vindas, ${session.user.name}!`);
      await navigate('/produtos', { replace: true });
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <>
      <AuthHeading
        title='Cadastre sua empresa'
        description='Crie a conta da empresa e comece a montar o catálogo.'
      />
      <form noValidate onSubmit={(event) => void onSubmit(event)} className='grid gap-5'>
        <FormField label='Nome da empresa' error={errors.companyName?.message} required>
          <Input autoComplete='organization' autoFocus {...form.register('companyName')} />
        </FormField>
        <FormField label='Seu nome' error={errors.name?.message} required>
          <Input autoComplete='name' {...form.register('name')} />
        </FormField>
        <FormField label='Email' error={errors.email?.message} required>
          <Input type='email' autoComplete='email' {...form.register('email')} />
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
          Criar conta
        </Button>
      </form>
      <AuthFooter>
        Já tem conta?{' '}
        <Link to='/entrar' className={authLinkClasses}>
          Entrar
        </Link>
      </AuthFooter>
    </>
  );
}
