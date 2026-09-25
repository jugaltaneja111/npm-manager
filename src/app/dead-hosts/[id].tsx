import { HostDetailScreen } from '@/components/host-screens';
import { deadHosts } from '@/resources/dead-hosts';

export default function Screen() {
  return <HostDetailScreen def={deadHosts} />;
}
