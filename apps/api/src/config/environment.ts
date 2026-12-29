import { z } from 'zod';
import {
  invalidProductionOrigins,
  missingStage,
} from '@assam/config/domains.cjs';

const httpUrl = z
  .url()
  .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol));
const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DEPLOYMENT_ENV: z
    .enum(['development', 'test', 'staging', 'production'])
    .optional(),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  PUBLIC_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(300),
  // Unset means open, except in production, where it means closed.
  REGISTRATION_MODE: z.enum(['open', 'closed']).optional(),
  WEB_BASE_URL: httpUrl,
  API_BASE_URL: httpUrl,
  DATABASE_URL: z.string().refine((value) => {
    try {
      return ['postgresql:', 'postgres:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }),
});

export type Environment = z.infer<typeof schema>;

export function validateEnvironment(
  input: Record<string, unknown>,
): Environment {
  const result = schema.safeParse(input);
  // Production is pinned to the official origins; other stages stay free.
  const origins = invalidProductionOrigins(input, [
    'WEB_BASE_URL',
    'API_BASE_URL',
    'ADMIN_BASE_URL',
  ]);
  // A production build must state its stage; otherwise production-only
  // guards (SMTP delivery, staging switches) would silently not apply.
  const stage = missingStage(input);
  if (!result.success || origins.length || stage.length) {
    const keys = [
      ...new Set([
        ...(result.success
          ? []
          : result.error.issues.map((issue) => issue.path.join('.'))),
        ...origins,
        ...stage,
      ]),
    ];
    const error = new Error(
      `Invalid environment variables: ${keys.join(', ')}`,
    );
    error.name = 'ConfigurationError';
    throw error;
  }
  return result.data;
}
