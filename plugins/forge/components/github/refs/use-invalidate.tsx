import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc';

export function useInvalidate() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries(trpc.integrations.pathFilter());
}
