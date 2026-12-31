import { QueryClient, focusManager } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

import { ApiError, TwoFactorRequiredError } from '@/api/errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retrying won't fix bad credentials, a 2FA prompt or an unexpected response shape.
      retry: (failureCount, error) => {
        if (error instanceof TwoFactorRequiredError) return false;
        if (error instanceof ApiError && ['auth', 'schema', 'http'].includes(error.kind))
          return false;
        return failureCount < 1;
      },
    },
  },
});

/** Refetch stale queries when the app returns to the foreground. */
export function bindQueryFocusToAppState() {
  if (Platform.OS === 'web') return () => {};
  const sub = AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
  return () => sub.remove();
}
