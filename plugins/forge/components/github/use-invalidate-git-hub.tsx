import { useTRPC } from '@dockflow/lib/trpc';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/** Refetch every GitHub query after a mutation (one cache namespace). */
export function useInvalidateGitHub(): () => void {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(
    () => void queryClient.invalidateQueries(trpc.integrations.pathFilter()),
    [queryClient, trpc],
  );
}
