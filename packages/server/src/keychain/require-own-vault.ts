import { TRPCError } from '@trpc/server';
import type { requireDb } from '../require-db';
import { findOwnVault } from './find-own-vault';

export async function requireOwnVault(db: ReturnType<typeof requireDb>, userId: string) {
  const vault = await findOwnVault(db, userId);
  if (!vault) throw new TRPCError({ code: 'NOT_FOUND', message: 'No vault for this account' });
  return vault;
}
