import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  // Connections per process (the API and the worker each have their own pool).
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET should be at least 32 characters'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64 encoded'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:5173/api/google/callback'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  BULL_BOARD_USER: z.string().min(1),
  BULL_BOARD_PASS: z.string().min(1),
  SYNC_INTERVAL_HOURS: z.coerce.number().positive().default(6),
  // AI tagging: any OpenAI-compatible chat endpoint. No AI_MODEL means the stage is off.
  AI_BASE_URL: z.url().default('https://generativelanguage.googleapis.com/v1beta/openai/'),
  AI_API_KEY: z.string().default(''),
  AI_MODEL: z.string().default(''),
  AI_RPM: z.coerce.number().int().positive().default(10),
  // Shared public demo. "false" hides it and refuses POST /api/auth/demo.
  DEMO_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Invalid environment variables:\n${issues}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
export const isAiTaggingEnabled = env.AI_MODEL !== '' && env.AI_API_KEY !== '';
