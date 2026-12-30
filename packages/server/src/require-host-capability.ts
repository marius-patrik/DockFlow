import type { HostCapabilityAccess } from '@dockflow/client/db/tables/host-capability-grants';
import { TRPCError } from '@trpc/server';
import { hasHostCapability } from './has-host-capability';

export async function requireHostCapability(input: {
  userId: string;
  host: string;
  path: string;
  access: HostCapabilityAccess;
}): Promise<void> {
  if (!(await hasHostCapability(input))) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message:
        `No ${input.access} capability grant for ${input.path} on host ${input.host}. ` +
        'An owner or admin can grant it in Settings → Host access.',
    });
  }
}
