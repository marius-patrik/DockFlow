import { TRPCError } from '@trpc/server';
import { hasHostAccess } from './has-host-access';

export async function requireHostAccess(userId: string): Promise<void> {
  if (!(await hasHostAccess(userId))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Host access required. The machine owner can grant it in Settings → Host access.',
    });
  }
}
