import { HostFormScreen } from '@/components/host-screens';
import { redirectionHosts } from '@/resources/redirection-hosts';

export default function Screen() {
  return <HostFormScreen def={redirectionHosts} mode="edit" />;
}
