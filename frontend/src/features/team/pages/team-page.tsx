import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { Button, PageHeader, Tabs } from '../../../components/ui';
import { useAuth } from '../../auth/components/auth-provider';
import { InvitationsTab } from '../components/invitations-tab';
import { InviteDialog } from '../components/invite-dialog';
import { MembersTab } from '../components/members-tab';

import type { InvitableRole } from '@mini-saas/shared';

type TeamTab = 'membros' | 'convites';

/** §21.3 — /equipe: abas Membros/Convites (owner e admin). A aba fica na URL (`?aba=`). */
export function TeamPage() {
  const { me, can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [inviting, setInviting] = useState(false);
  const canInvite = can('invitations:manage');
  const tab: TeamTab = searchParams.get('aba') === 'convites' && canInvite ? 'convites' : 'membros';
  const invitableRoles: InvitableRole[] =
    me?.user.role === 'owner' ? ['admin', 'member'] : ['member'];

  function selectTab(value: TeamTab) {
    setSearchParams(value === 'membros' ? {} : { aba: value }, { replace: true });
  }

  return (
    <div className='grid gap-8'>
      <PageHeader
        eyebrow='Empresa'
        title='Equipe'
        description='Gerencie quem acessa o catálogo e o que cada pessoa pode fazer.'
        actions={
          canInvite && (
            <Button onClick={() => setInviting(true)}>
              <UserPlus className='size-4' />
              Convidar pessoa
            </Button>
          )
        }
      />
      <Tabs<TeamTab>
        label='Equipe'
        value={tab}
        onValueChange={selectTab}
        items={[
          { value: 'membros', label: 'Membros', content: <MembersTab /> },
          ...(canInvite
            ? [
                {
                  value: 'convites' as const,
                  label: 'Convites',
                  content: <InvitationsTab onInvite={() => setInviting(true)} />,
                },
              ]
            : []),
        ]}
      />
      <InviteDialog
        open={inviting}
        roles={invitableRoles}
        onClose={() => setInviting(false)}
        onInvited={() => {
          setInviting(false);
          selectTab('convites');
        }}
      />
    </div>
  );
}
