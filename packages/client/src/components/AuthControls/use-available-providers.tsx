import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc';
import { providers } from './part-01';

export function useAvailableProviders() {
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  return providers.filter((provider) => configured?.[provider.id]);
}
