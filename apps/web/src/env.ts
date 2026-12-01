import { z } from 'zod';

export function validateWebEnvironment(input: Record<string, unknown>) {
  const result = z
    .object({
      NEXT_PUBLIC_API_BASE_URL: z
        .url()
        .refine((value) =>
          ['http:', 'https:'].includes(new URL(value).protocol),
        ),
    })
    .safeParse(input);
  if (!result.success)
    throw new Error('Invalid environment variable: NEXT_PUBLIC_API_BASE_URL');
  return result.data;
}
