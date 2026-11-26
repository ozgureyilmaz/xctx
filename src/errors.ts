import { z } from 'zod';

const codes = [
  'INVALID_URL', 'UNSUPPORTED_HOST', 'INVALID_POST_ID', 'MANUAL_CONTENT_REQUIRED',
  'PROVIDER_DISABLED', 'PROVIDER_POLICY_UNVERIFIED', 'ARCHIVE_NOT_IMPORTED',
  'STYLE_NOT_CONFIGURED', 'ZERO_COST_VIOLATION', 'INTERNAL_ERROR',
] as const;

type ErrorCode = typeof codes[number];

export class XctxError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly nextAction?: string) {
    super(message);
    this.name = 'XctxError';
  }
}

export const failureSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: z.enum(codes),
    message: z.string(),
    retryable: z.literal(false),
    nextAction: z.string().optional(),
  }),
  warnings: z.array(z.string()),
});

export function failure(error: unknown): z.infer<typeof failureSchema> {
  const safe = error instanceof XctxError
    ? error
    : new XctxError('INTERNAL_ERROR', 'The operation failed. Check the local context store.');
  return {
    ok: false,
    error: {
      code: safe.code,
      message: safe.message,
      retryable: false,
      ...(safe.nextAction && { nextAction: safe.nextAction }),
    },
    warnings: [],
  };
}
