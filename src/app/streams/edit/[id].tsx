import { HostFormScreen } from '@/components/host-screens';
import { streams } from '@/resources/streams';

export default function Screen() {
  return <HostFormScreen def={streams} mode="edit" />;
}
