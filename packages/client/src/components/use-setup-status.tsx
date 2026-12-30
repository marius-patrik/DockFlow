import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc';

/** Shared setup.status query (checklist + setup-status shell element). */
export function useSetupStatus() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.setup.status.queryOptions(), staleTime: 30_000 });
}
