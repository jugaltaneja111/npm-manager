import { QueryClient } from '@tanstack/react-query';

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
