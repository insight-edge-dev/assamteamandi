import { z } from 'zod';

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
  if (!result.success) {
    const keys = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
    ];
    throw new Error(`Invalid environment variables: ${keys.join(', ')}`);
  }
  return result.data;
}
