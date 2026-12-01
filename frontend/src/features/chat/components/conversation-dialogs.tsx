import { zodResolver } from '@hookform/resolvers/zod';
import { CONVERSATION_TITLE_MAX_LENGTH, conversationUpdateSchema } from '@mini-saas/shared';
import { useId } from 'react';
import { useForm } from 'react-hook-form';

import {
  Alert,
  Button,
  ConfirmDialog,
  Dialog,
  FormField,
  Input,
  toast,
} from '../../../components/ui';
import { applyApiErrors, errorMessage } from '../../../lib/form';
import { useDeleteConversation, useRenameConversation } from '../hooks/use-chat';

import type { ConversationDTO } from '@mini-saas/shared';
import type { z } from 'zod';

type ConversationRef = Pick<ConversationDTO, 'id' | 'title'>;
type RenameValues = z.input<typeof conversationUpdateSchema>;

function RenameForm({
  conversation,
  onClose,
}: {
  conversation: ConversationRef;
  onClose: () => void;
}) {
  const formId = useId();
  const rename = useRenameConversation();
  const form = useForm<RenameValues, unknown, z.output<typeof conversationUpdateSchema>>({
    resolver: zodResolver(conversationUpdateSchema),
    defaultValues: { title: conversation.title },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ title }) => {
    try {
      await rename.mutateAsync({ id: conversation.id, title });
      toast.success('Conversa renomeada');
      onClose();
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
        <FormField label='Título' error={errors.title?.message} required>
          <Input
            autoFocus
            autoComplete='off'
            maxLength={CONVERSATION_TITLE_MAX_LENGTH}
            {...form.register('title')}
          />
        </FormField>
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
      </form>
      <div className='flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end'>
        <Button variant='secondary' onClick={onClose} disabled={isSubmitting}>
          Cancelar
        </Button>
        <Button type='submit' form={formId} loading={isSubmitting} disabled={isSubmitting}>
          Salvar
        </Button>
      </div>
    </>
  );
}

export function RenameConversationDialog({
  conversation,
  onClose,
}: {
  conversation: ConversationRef | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={conversation !== null} onClose={onClose} title='Renomear conversa' size='sm'>
      {/* Montado só aberto: cada abertura começa com o título atual. */}
      {conversation && <RenameForm conversation={conversation} onClose={onClose} />}
    </Dialog>
  );
}

/** Exclui a conversa, as mensagens e a memória do agente (§14.10). */
export function DeleteConversationDialog({
  conversation,
  onClose,
  onDeleted,
}: {
  conversation: ConversationRef | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const remove = useDeleteConversation();

  function confirm() {
    if (!conversation) return;
    remove.mutate(conversation.id, {
      onSuccess: () => {
        toast.success('Conversa excluída', conversation.title);
        onClose();
        onDeleted(conversation.id);
      },
      onError: (error) => {
        toast.error('Não foi possível excluir', errorMessage(error));
        onClose();
      },
    });
  }

  return (
    <ConfirmDialog
      open={conversation !== null}
      onClose={onClose}
      onConfirm={confirm}
      loading={remove.isPending}
      variant='danger'
      title='Excluir conversa?'
      description={`"${conversation?.title ?? ''}" e todas as mensagens serão excluídas definitivamente.`}
      confirmLabel='Excluir'
    />
  );
}
