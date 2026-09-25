import { router } from 'expo-router';

import { ServerForm } from '@/components/server-form';

export default function NewServerScreen() {
  return <ServerForm onDone={() => router.back()} />;
}
