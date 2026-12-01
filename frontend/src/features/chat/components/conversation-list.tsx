import { Ellipsis, MessageSquarePlus, Pencil, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink } from 'react-router';

import {
  Button,
  buttonVariants,
  Dropdown,
  IconButton,
  Input,
  Skeleton,
  Spinner,
} from '../../../components/ui';
import { cn } from '../../../lib/cn';
import { formatRelative } from '../../../lib/format';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { useConversations } from '../hooks/use-chat';

import type { ConversationDTO } from '@mini-saas/shared';

export interface ConversationActionsProps {
  conversation: ConversationDTO;
  onRename: (conversation: ConversationDTO) => void;
  onDelete: (conversation: ConversationDTO) => void;
}

/** Menu "Renomear / Excluir" de uma conversa (lista e cabeçalho da conversa aberta). */
export function ConversationActions({
  conversation,
  onRename,
  onDelete,
}: ConversationActionsProps) {
  return (
    <Dropdown
      label={`Ações da conversa ${conversation.title}`}
      items={[
        { label: 'Renomear', icon: <Pencil />, onSelect: () => onRename(conversation) },
        {
          label: 'Excluir',
          icon: <Trash2 />,
          danger: true,
          // §14.10 — conversa respondendo não pode ser excluída (409).
          disabled: conversation.status === 'responding',
          onSelect: () => onDelete(conversation),
        },
      ]}
      trigger={(props) => (
        <IconButton {...props} label={`Ações da conversa ${conversation.title}`} variant='ghost'>
          <Ellipsis />
        </IconButton>
      )}
    />
  );
}

interface ConversationListProps {
  onNavigate?: () => void;
  onRename: (conversation: ConversationDTO) => void;
  onDelete: (conversation: ConversationDTO) => void;
}

/** §21.3 — histórico de conversas (busca no título, renomear, excluir), mais recente primeiro. */
export function ConversationList({ onNavigate, onRename, onDelete }: ConversationListProps) {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim());
  const query = useConversations(q ? { q } : {});
  const conversations = query.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className='flex h-full min-h-0 flex-col'>
      <div className='grid gap-3 p-4'>
        <Link to='/chat' onClick={onNavigate} className={buttonVariants({ className: 'w-full' })}>
          <MessageSquarePlus className='size-4' />
          Nova conversa
        </Link>
        <div role='search'>
          <label htmlFor='buscar-conversas' className='sr-only'>
            Buscar conversas
          </label>
          <Input
            id='buscar-conversas'
            type='search'
            placeholder='Buscar conversas'
            maxLength={100}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            leadingIcon={<Search />}
          />
        </div>
      </div>

      <div className='min-h-0 flex-1 overflow-y-auto px-3 pb-4'>
        {query.isPending ? (
          <div role='status' aria-label='Carregando conversas' className='grid gap-2 px-1'>
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className='h-14 w-full rounded-2xl' />
            ))}
          </div>
        ) : query.isError ? (
          <div role='alert' className='grid justify-items-center gap-3 px-3 py-8 text-center'>
            <p className='text-[13.5px] text-fg-muted'>Não foi possível carregar as conversas.</p>
            <Button variant='secondary' size='sm' onClick={() => void query.refetch()}>
              Tentar novamente
            </Button>
          </div>
        ) : conversations.length === 0 ? (
          <p className='px-3 py-8 text-center text-[13.5px] text-fg-muted'>
            {q ? 'Nenhuma conversa encontrada.' : 'Suas conversas aparecem aqui.'}
          </p>
        ) : (
          <>
            <ul aria-label='Conversas' className='grid gap-1'>
              {conversations.map((conversation) => (
                <li key={conversation.id} className='group relative'>
                  <NavLink
                    to={`/chat/${conversation.id}`}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'grid min-h-14 gap-0.5 rounded-2xl py-2.5 pr-12 pl-4 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-focus',
                        isActive ? 'bg-brand-400/10 ring-1 ring-brand-400/20' : 'hover:bg-white/5',
                      )
                    }
                  >
                    <span className='truncate text-[13.5px] font-medium text-fg'>
                      {conversation.title}
                    </span>
                    <span className='flex items-center gap-1.5 text-[12px] text-fg-muted'>
                      {conversation.status === 'responding' && (
                        <Spinner className='size-3 text-brand-400' label='Respondendo' />
                      )}
                      {formatRelative(conversation.lastMessageAt)}
                    </span>
                  </NavLink>
                  <div className='absolute top-1/2 right-2 -translate-y-1/2'>
                    <ConversationActions
                      conversation={conversation}
                      onRename={onRename}
                      onDelete={onDelete}
                    />
                  </div>
                </li>
              ))}
            </ul>
            {query.hasNextPage && (
              <div className='flex justify-center pt-3'>
                <Button
                  variant='ghost'
                  size='sm'
                  loading={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  Carregar mais
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
