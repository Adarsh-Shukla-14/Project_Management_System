import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const defaultEvidenceDir = path.resolve(
  __dirname,
  '../../../storage/evidence',
)

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(8080),

  HOST: z
    .string()
    .trim()
    .min(1)
    .default('0.0.0.0'),

  FRONTEND_URL: z
    .string()
    .url()
    .default('http://localhost:5173'),

  DATABASE_URL: z
    .string()
    .trim()
    .min(1)
    .optional(),

  ALLOW_PUBLIC_REGISTRATION: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  SESSION_COOKIE_NAME: z
    .string()
    .trim()
    .min(1)
    .default('pms_session'),

  SESSION_TTL_HOURS: z.coerce
    .number()
    .int()
    .min(1)
    .max(720)
    .default(168),

  EVIDENCE_STORAGE_DIR: z
    .string()
    .trim()
    .min(1)
    .default(defaultEvidenceDir),

  MAX_EVIDENCE_SIZE_MB: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(10),

  GITHUB_TOKEN: z
    .string()
    .trim()
    .optional(),
}).superRefine((data, context) => {
  if (data.NODE_ENV === 'production' && !data.DATABASE_URL) {
    context.addIssue({
      code: 'custom',
      path: ['DATABASE_URL'],
      message: 'DATABASE_URL is required in production.',
    })
  }
})

const result = envSchema.safeParse(process.env)

if (!result.success) {
  const formattedErrors = result.error.issues
    .map((issue) => {
      const field = issue.path.join('.') || 'environment'
      return `- ${field}: ${issue.message}`
    })
    .join('\n')

  throw new Error(
    `Backend environment validation failed:\n${formattedErrors}`,
  )
}

export const env = result.data
