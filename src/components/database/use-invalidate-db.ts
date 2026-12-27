import { useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc';

export function useInvalidateDb() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries(trpc.db.pathFilter());
}
