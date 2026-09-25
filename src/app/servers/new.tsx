import { goBackOr } from '@/lib/navigation';
import { ServerForm } from '@/components/server-form';

export default function NewServerScreen() {
  return <ServerForm onDone={() => goBackOr('/')} />;
}
