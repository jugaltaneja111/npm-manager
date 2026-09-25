import { goBackOr } from '@/lib/navigation';
import { NoServer } from '@/components/no-server';
import { ProxyHostForm } from '@/components/proxy-host-form';
import { useActiveSession } from '@/hooks/use-session';

export default function NewProxyHostScreen() {
  const active = useActiveSession();
  if (!active) return <NoServer />;
  return (
    <ProxyHostForm
      serverId={active.server.id}
      session={active.session}
      onDone={() => goBackOr('/proxy-hosts')}
      onCancel={() => goBackOr('/proxy-hosts')}
    />
  );
}
