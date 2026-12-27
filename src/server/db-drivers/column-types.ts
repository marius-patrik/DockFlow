import type { Engine } from './driver-types';

/** Column types the UI offers per engine; anything else is rejected. */
export const COLUMN_TYPES: Record<Engine, readonly string[]> = {
  postgres: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'timestamptz',
    'date',
    'numeric',
    'uuid',
    'jsonb',
    'serial',
    'bigserial',
  ],
  mysql: [
    'text',
    'varchar',
    'integer',
    'bigint',
    'boolean',
    'datetime',
    'date',
    'decimal',
    'json',
    'serial',
    'bigserial',
  ],
  sqlite: ['text', 'integer', 'real', 'blob', 'numeric', 'boolean', 'datetime', 'json', 'serial'],
};
