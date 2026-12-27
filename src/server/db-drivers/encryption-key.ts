import { createHash } from 'node:crypto';
import { TRPCError } from '@trpc/server';

export function encryptionKey(): Buffer {
  const secret = process.env.DB_CONNECTION_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'Set DB_CONNECTION_SECRET (or BETTER_AUTH_SECRET) to store connection passwords',
    });
  }
  return createHash('sha256').update(secret).digest();
}
