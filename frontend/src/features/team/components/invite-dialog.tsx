import { zodResolver } from '@hookform/resolvers/zod';
import { createInvitationSchema, type InvitableRole } from '@mini-saas/shared';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import { Alert, Button, Dialog, FormField, Input, Select, toast } from '../../../components/ui';
import { applyApiErrors } from '../../../lib/form';
import { ROLE_LABELS } from '../../auth/role-labels';
import { useCreateInvitation } from '../hooks/use-team';

import type { z } from 'zod';

type InviteValues = z.input<typeof createInvitationSchema>;

interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  /** §13 — owner convida admin/member; admin só member. */
  roles: InvitableRole[];
  onInvited: () => void;
}

function InviteForm({ roles, onClose, onInvited }: Omit<InviteDialogProps, 'open'>) {
  const formId = useId();
  const createInvitation = useCreateInvitation();
  const form = useForm<InviteValues, unknown, z.output<typeof createInvitationSchema>>({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: { email: '', role: 'member' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const invitation = await createInvitation.mutateAsync(values);
      toast.success('Convite enviado', `Enviamos o convite para ${invitation.email}.`);
      onInvited();
    } catch (error) {
      applyApiErrors(form, error);
    }
  });

  return (
    <>
      <form
        id={formId}
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className='grid gap-5'
      >
        <FormField label='Email' error={errors.email?.message} required>
          <Input type='email' autoComplete='off' autoFocus {...form.register('email')} />
        </FormField>
        <FormField
          label='Papel'
          error={errors.role?.message}
          hint={
            roles.includes('admin')
              ? 'Administradores gerenciam produtos e convidam membros.'
              : 'Administradores só podem convidar membros.'
          }
          required
        >
          <Select
            options={roles.map((role) => ({ value: role, label: ROLE_LABELS[role] }))}
            {...form.register('role')}
          />
        </FormField>
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
      </form>
      <div className='flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end'>
        <Button variant='secondary' onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type='submit' form={formId} loading={isSubmitting} disabled={isSubmitting}>
          Enviar convite
        </Button>
      </div>
    </>
  );
}

/** Convidar pessoa (email + papel); o email sai pela fila (§14.7). */
export function InviteDialog({ open, onClose, roles, onInvited }: InviteDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title='Convidar pessoa'
      description='A pessoa recebe um link por email, válido por 7 dias, para criar o acesso.'
      size='sm'
    >
      {/* Montado só aberto: cada abertura começa com o formulário limpo. */}
      {open && <InviteForm roles={roles} onClose={onClose} onInvited={onInvited} />}
    </Dialog>
  );
}
