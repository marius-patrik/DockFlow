import { z } from 'zod';

export const ALL_COLUMN_TYPES = [
  'text',
  'varchar',
  'integer',
  'bigint',
  'boolean',
  'timestamptz',
  'datetime',
  'date',
  'numeric',
  'decimal',
  'real',
  'blob',
  'uuid',
  'jsonb',
  'json',
  'serial',
  'bigserial',
] as const;

export const columnInput = z.object({
  name: z.string().min(1).max(63),
  type: z.enum(ALL_COLUMN_TYPES),
  nullable: z.boolean().default(true),
  primaryKey: z.boolean().default(false),
  default: z.string().max(500).optional(),
});

export const connectionId = z.number().int().positive().nullable().optional();
export const base = z.object({ connectionId });
export const schemaTable = base.extend({ schema: z.string().min(1), table: z.string().min(1) });

export const connectionDraft = z.object({
  name: z.string().min(1).max(100),
  engine: z.enum(['postgres', 'mysql', 'sqlite']),
  host: z.string().max(255).nullable().optional(),
  port: z.number().int().min(1).max(65535).nullable().optional(),
  database: z.string().max(255).nullable().optional(),
  username: z.string().max(255).nullable().optional(),
  /** Plaintext on the way in only; empty/undefined on update keeps the old one. */
  password: z.string().max(1000).nullable().optional(),
  ssl: z.boolean().default(false),
  filePath: z.string().max(500).nullable().optional(),
});
