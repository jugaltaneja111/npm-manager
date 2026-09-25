import { HostListScreen } from '@/components/host-screens';
import { redirectionHosts } from '@/resources/redirection-hosts';

export default function Screen() {
  return <HostListScreen def={redirectionHosts} />;
}
