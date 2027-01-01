import { useCallback } from 'react';
import { Alert, Platform } from 'react-native';

import { verifyTwoFactor } from '@/api/auth';
import { describeError, sentence } from '@/api/errors';
import type { TokenResponse } from '@/api/schemas';
import { promptForText } from '@/components/text-prompt';

const TITLE = 'Two-factor code';
const FIRST_MESSAGE = 'Enter the 6-digit code from your authenticator app, or a backup code.';

/** iOS: native Alert.prompt. Elsewhere Alert.prompt doesn't exist, so use our own dialog. */
function askForCode(message: string): Promise<string | null> {
  if (Platform.OS !== 'ios') return promptForText(TITLE, message, 'Verify');
  return new Promise((resolve) =>
    Alert.prompt(
      TITLE,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Verify', onPress: (code?: string) => resolve(code ?? '') },
      ],
      'plain-text',
      '',
      // Backup codes are 8-character hex, so a number pad cannot type them.
      'ascii-capable',
    ),
  );
}

/** Prompts for a 2FA code and exchanges it for a token; re-asks on a wrong code. Null if cancelled. */
export function useTwoFactorPrompt() {
  return useCallback(
    async (baseUrl: string, challengeToken: string): Promise<TokenResponse | null> => {
      let message = FIRST_MESSAGE;
      for (;;) {
        const code = await askForCode(message);
        if (code === null) return null;
        try {
          return await verifyTwoFactor(baseUrl, challengeToken, code);
        } catch (err) {
          message = `${sentence(describeError(err))} Try again.`;
        }
      }
    },
    [],
  );
}
