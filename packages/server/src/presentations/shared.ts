import type { presentations } from '@dockflow/client/db/schema';
import { slideDeckSchema } from '@dockflow/plugin-slide/functions/slide-model';
import { z } from 'zod';
import type { presentations } from '../db/schema';

export const MAX_PPTX_BYTES = 64 * 1024 * 1024;
export const nameInput = z.string().trim().min(1).max(300);

export function toClient(row: typeof presentations.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    deck: slideDeckSchema.parse(row.deck),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Slide presentations. Every procedure is an MCP tool automatically. */
