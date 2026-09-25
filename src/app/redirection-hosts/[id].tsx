import { HostDetailScreen } from '@/components/host-screens';
import { redirectionHosts } from '@/resources/redirection-hosts';

export default function Screen() {
  return <HostDetailScreen def={redirectionHosts} />;
}
