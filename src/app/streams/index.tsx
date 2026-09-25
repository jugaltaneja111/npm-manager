import { HostListScreen } from '@/components/host-screens';
import { streams } from '@/resources/streams';

export default function Screen() {
  return <HostListScreen def={streams} />;
}
