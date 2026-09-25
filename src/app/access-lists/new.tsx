import { goBackOr } from '@/lib/navigation';
import { AccessListForm } from '@/components/access-list-form';
import { NoServer } from '@/components/no-server';
import { useActiveSession } from '@/hooks/use-session';

export default function NewAccessListScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <AccessListForm
      serverId={active.server.id}
      session={active.session}
      onDone={() => goBackOr('/access-lists')}
    />
  );
}
