import type { ZodError } from 'zod';

export type ApiErrorKind =
  | 'network' // server unreachable, DNS, TLS, refused
  | 'timeout'
  | 'auth' // bad credentials, expired/invalid token that could not be renewed
  | 'http' // any other non-2xx from NPM
  | 'schema'; // response did not match what we expect from NPM 2.15

/** Normalised error for everything the API layer throws. Messages are safe to show to the user. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

export class SchemaError extends ApiError {
  readonly path: string;
  readonly issues: string[];

  constructor(path: string, error: ZodError) {
    super('schema', `Unexpected response from the server for ${path}.`);
    this.name = 'SchemaError';
    this.path = path;
    this.issues = error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
  }
}

/** Thrown when login needs a 2FA code. The UI prompts for the code and calls `verifyTwoFactor`. */
export class TwoFactorRequiredError extends Error {
  readonly challengeToken: string;

  constructor(challengeToken: string) {
    super('Two-factor authentication code required.');
    this.name = 'TwoFactorRequiredError';
    this.challengeToken = challengeToken;
  }
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError || error instanceof TwoFactorRequiredError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

/** Ends a message with punctuation so another sentence can follow it. */
export const sentence = (message: string) =>
  /[.!?]$/.test(message.trim()) ? message.trim() : `${message.trim()}.`;
