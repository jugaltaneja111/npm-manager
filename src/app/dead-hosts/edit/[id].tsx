import { HostFormScreen } from '@/components/host-screens';
import { deadHosts } from '@/resources/dead-hosts';

export default function Screen() {
  return <HostFormScreen def={deadHosts} mode="edit" />;
}
