import { MessageSquareOff, MessagesSquare, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import {
  Alert,
  Button,
  buttonVariants,
  Drawer,
  EmptyState,
  ErrorState,
  Skeleton,
  toast,
} from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import { errorMessage } from '../../../lib/form';
import { useAuth } from '../../auth/components/auth-provider';
import { ChatComposer } from '../components/chat-composer';
import {
  DeleteConversationDialog,
  RenameConversationDialog,
} from '../components/conversation-dialogs';
import { ConversationActions, ConversationList } from '../components/conversation-list';
import { MessageList } from '../components/message-list';
import {
  flattenMessages,
  isAnswering,
  optimisticMessages,
  useConversation,
  useMessages,
  useSendMessage,
} from '../hooks/use-chat';
import { useChatRealtime } from '../hooks/use-chat-realtime';

import type { ConversationDTO } from '@mini-saas/shared';

// §21.3 — sugestões clicáveis da conversa nova.
const SUGGESTIONS = [
  'Quais produtos custam menos de R$ 100?',
  'Quais categorias vocês têm?',
  'Qual o produto mais caro?',
];

function ChatWelcome({ onPick, disabled }: { onPick: (text: string) => void; disabled: boolean }) {
  const { me } = useAuth();
  const firstName = me?.user.name.split(' ')[0];
  return (
    <div className='flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8 text-center'>
      <span
        aria-hidden
        className='flex size-12 items-center justify-center rounded-2xl bg-brand-400/10 text-brand-400 ring-1 ring-brand-400/20'
      >
        <Sparkles className='size-5' />
      </span>
      <h2 className='mt-5 text-[20px] leading-snug font-semibold tracking-[-0.015em] text-fg'>
        {firstName ? `Olá, ${firstName}!` : 'Olá!'} Como posso ajudar?
      </h2>
      <p className='mt-2 max-w-md text-[13.5px] leading-relaxed text-fg-muted'>
        Pergunte sobre preços, categorias e detalhes dos produtos do catálogo da sua empresa.
      </p>
      <ul aria-label='Sugestões de perguntas' className='mt-6 grid w-full max-w-md gap-2'>
        {SUGGESTIONS.map((suggestion) => (
          <li key={suggestion}>
            <button
              type='button'
              disabled={disabled}
              onClick={() => onPick(suggestion)}
              className='min-h-11 w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-left text-[13.5px] text-white/80 transition-colors outline-none hover:border-brand-400/50 hover:bg-white/[0.06] hover:text-fg focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50'
            >
              {suggestion}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div
      role='status'
      aria-label='Carregando mensagens'
      className='mx-auto grid w-full max-w-3xl flex-1 content-start gap-5 px-4 py-6 sm:px-6'
    >
      <Skeleton className='ml-auto h-12 w-2/3 rounded-3xl sm:w-1/2' />
      <Skeleton className='h-28 w-5/6 rounded-3xl sm:w-2/3' />
      <Skeleton className='ml-auto h-12 w-1/2 rounded-3xl sm:w-1/3' />
      <Skeleton className='h-20 w-3/4 rounded-3xl sm:w-1/2' />
    </div>
  );
}

const isNotFound = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

interface ConversationPanelProps {
  conversationId: string | undefined;
  onOpenList: () => void;
  onRename: (conversation: ConversationDTO) => void;
  onDelete: (conversation: ConversationDTO) => void;
}

/** Área da conversa: cabeçalho, timeline (ou boas-vindas) e campo de envio. */
function ConversationPanel({
  conversationId,
  onOpenList,
  onRename,
  onDelete,
}: ConversationPanelProps) {
  const navigate = useNavigate();
  const conversation = useConversation(conversationId);
  const messagesQuery = useMessages(conversationId);
  const send = useSendMessage();
  const [draft, setDraft] = useState('');
  const [followSignal, setFollowSignal] = useState(0);
  // Conversa nova: a pergunta aparece na hora; a timeline em cache só existe depois do 202.
  const [pendingText, setPendingText] = useState<string | null>(null);

  const messages = useMemo(
    () =>
      conversationId
        ? flattenMessages(messagesQuery.data)
        : pendingText
          ? optimisticMessages('nova', pendingText)
          : [],
    [conversationId, messagesQuery.data, pendingText],
  );
  const busy = send.isPending || messages.some(isAnswering);

  function submit(text: string) {
    if (busy) return;
    setDraft('');
    setFollowSignal((value) => value + 1);
    if (!conversationId) setPendingText(text);
    send.mutate(
      { message: text, ...(conversationId && { conversationId }) },
      {
        onSuccess: ({ conversation: created }) => {
          if (!conversationId) void navigate(`/chat/${created.id}`, { replace: true });
        },
        onError: (error) => {
          setPendingText(null);
          // Devolve a pergunta ao campo para não perder o texto.
          setDraft((current) => current || text);
          toast.error('Não foi possível enviar', errorMessage(error));
        },
      },
    );
  }

  if (conversationId && (isNotFound(conversation.error) || isNotFound(messagesQuery.error))) {
    return (
      <div className='flex flex-1 items-center justify-center p-5'>
        <EmptyState
          icon={<MessageSquareOff />}
          title='Conversa não encontrada'
          description='Ela pode ter sido excluída. Comece uma nova conversa ou escolha outra na lista.'
          action={
            <Link to='/chat' className={buttonVariants()}>
              Nova conversa
            </Link>
          }
        />
      </div>
    );
  }

  const title = conversationId ? (conversation.data?.title ?? '') : 'Nova conversa';

  return (
    <section aria-labelledby='titulo-conversa' className='flex min-h-0 min-w-0 flex-1 flex-col'>
      <header className='flex h-14 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3 sm:px-5'>
        <Button variant='ghost' size='sm' className='lg:hidden' onClick={onOpenList}>
          <MessagesSquare className='size-4' />
          Conversas
        </Button>
        <h1
          id='titulo-conversa'
          className='min-w-0 flex-1 truncate text-[15px] font-semibold text-fg lg:pl-1'
        >
          {title || <span className='font-normal text-fg-muted'>Carregando conversa...</span>}
        </h1>
        {conversation.data && (
          <ConversationActions
            conversation={conversation.data}
            onRename={onRename}
            onDelete={onDelete}
          />
        )}
      </header>

      {!conversationId && !pendingText ? (
        <ChatWelcome onPick={submit} disabled={busy} />
      ) : conversationId && messagesQuery.isPending ? (
        <MessagesSkeleton />
      ) : conversationId && messagesQuery.isError && !messagesQuery.data ? (
        <div className='flex flex-1 items-center justify-center p-5'>
          <ErrorState
            description={errorMessage(messagesQuery.error)}
            onRetry={() => void messagesQuery.refetch()}
            retrying={messagesQuery.isFetching}
          />
        </div>
      ) : (
        <MessageList
          messages={messages}
          hasOlder={messagesQuery.hasNextPage}
          loadingOlder={messagesQuery.isFetchingNextPage}
          // Rolagem e botão podem pedir a mesma página: uma busca em andamento não é refeita.
          onLoadOlder={() => void messagesQuery.fetchNextPage({ cancelRefetch: false })}
          followSignal={followSignal}
          header={
            messagesQuery.isFetchNextPageError && (
              <Alert>Não foi possível carregar as mensagens anteriores.</Alert>
            )
          }
        />
      )}

      <ChatComposer value={draft} onChange={setDraft} onSubmit={submit} busy={busy} />
    </section>
  );
}

/**
 * §21.3 — chat com o agente de catálogo: lista de conversas (coluna ≥ 1024 px, drawer abaixo) e a
 * conversa aberta. `/chat` começa uma conversa nova; o 1º envio leva para `/chat/:conversationId`.
 */
export function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const [listOpen, setListOpen] = useState(false);
  const [renaming, setRenaming] = useState<ConversationDTO | null>(null);
  const [deleting, setDeleting] = useState<ConversationDTO | null>(null);
  useChatRealtime();

  const listProps = { onRename: setRenaming, onDelete: setDeleting };

  return (
    <div className='flex min-h-0 flex-1'>
      <aside
        aria-label='Histórico de conversas'
        className='hidden w-72 shrink-0 border-r border-white/[0.06] lg:block'
      >
        <ConversationList {...listProps} />
      </aside>
      <Drawer open={listOpen} onClose={() => setListOpen(false)} title='Conversas'>
        <ConversationList {...listProps} onNavigate={() => setListOpen(false)} />
      </Drawer>

      {/* Uma instância por conversa: rascunho, rolagem e envio pendente não vazam entre elas. */}
      <ConversationPanel
        key={conversationId ?? 'nova'}
        conversationId={conversationId}
        onOpenList={() => setListOpen(true)}
        {...listProps}
      />

      <RenameConversationDialog conversation={renaming} onClose={() => setRenaming(null)} />
      <DeleteConversationDialog
        conversation={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(id) => {
          if (id === conversationId) void navigate('/chat', { replace: true });
        }}
      />
    </div>
  );
}
