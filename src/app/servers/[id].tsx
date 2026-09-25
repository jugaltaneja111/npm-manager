import { useLocalSearchParams } from 'expo-router';
import { goBackOr } from '@/lib/navigation';
import { Text } from 'react-native';

import { ServerForm } from '@/components/server-form';
import { useServers } from '@/store/servers';

export default function EditServerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const server = useServers((s) => s.servers.find((x) => x.id === id));
  if (!server) return <Text>Server not found.</Text>;
  return <ServerForm server={server} onDone={() => goBackOr('/')} />;
}
