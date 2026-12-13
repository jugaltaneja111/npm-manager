import { useColorScheme as useSystemColorScheme } from 'react-native';

import { useSettings } from '@/store/settings';

/** The theme chosen in Settings, or the device's when that is "System". */
export function useColorScheme() {
  const system = useSystemColorScheme();
  const appearance = useSettings((s) => s.appearance);
  return appearance === 'system' ? system : appearance;
}
