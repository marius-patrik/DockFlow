import { useTRPC } from '@dockflow/sdk/trpc';
import { useQueryClient } from '@tanstack/react-query';

export function useInvalidate() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
}
