import { useCallback } from 'react';
import { Alert } from 'react-native';

import { verifyTwoFactor } from '@/api/auth';
import { describeError } from '@/api/errors';
import type { TokenResponse } from '@/api/schemas';

/** Prompts for a 2FA code (iOS Alert.prompt) and exchanges it for a token. Resolves null if cancelled. */
export function useTwoFactorPrompt() {
  return useCallback(
    (baseUrl: string, challengeToken: string): Promise<TokenResponse | null> =>
      new Promise((resolve) => {
        const ask = (message: string) =>
          Alert.prompt(
            'Two-factor code',
            message,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
              {
                text: 'Verify',
                onPress: async (code?: string) => {
                  try {
                    resolve(await verifyTwoFactor(baseUrl, challengeToken, code ?? ''));
                  } catch (err) {
                    ask(`${describeError(err)} Try again.`);
                  }
                },
              },
            ],
            'plain-text',
            '',
            'number-pad',
          );
        ask('Enter the 6-digit code from your authenticator app, or a backup code.');
      }),
    [],
  );
}
