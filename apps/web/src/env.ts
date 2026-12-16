import { z } from 'zod';
import {
  invalidProductionOrigins,
  missingStage,
} from '@assam/config/domains.cjs';

export function validateWebEnvironment(input: Record<string, unknown>) {
  const result = z
    .object({
      NEXT_PUBLIC_API_BASE_URL: z.url().refine((value) => {
        try {
          return ['http:', 'https:'].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }),
    })
    .safeParse(input);
  // Production is pinned to the official public origins; names only.
  const invalid = [
    ...new Set([
      ...(result.success ? [] : ['NEXT_PUBLIC_API_BASE_URL']),
      ...missingStage(input),
      ...invalidProductionOrigins(input, [
        'WEB_BASE_URL',
        'NEXT_PUBLIC_API_BASE_URL',
      ]),
    ]),
  ];
  if (!result.success || invalid.length) {
    const error = new Error(
      `Invalid environment variable${invalid.length > 1 ? 's' : ''}: ${invalid.join(', ')}`,
    );
    error.name = 'ConfigurationError';
    throw error;
  }
  return result.data;
}
