import { HostDetailScreen } from '@/components/host-screens';
import { streams } from '@/resources/streams';

export default function Screen() {
  return <HostDetailScreen def={streams} />;
}
