import { useQuery } from '@tanstack/react-query';
import { Database } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import { openPanel } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import type { ShellElementProps } from './part-01';

export function DbHealthElement({ region }: ShellElementProps) {
  const trpc = useTRPC();
  const health = useQuery({
    ...trpc.health.queryOptions(),
    refetchInterval: 15_000,
  });
  return (
    <Button
      variant="plain"
      size="none"
      type="button"
      onClick={() => openPanel('data')}
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap hover:text-foreground ${
        region === 'sidebar' ? 'w-full px-(--tab-spacing) py-1' : ''
      }`}
    >
      <Database className="size-3.5 shrink-0" />
      {health.isError
        ? 'API offline'
        : health.data
          ? `database: ${health.data.database}`
          : 'checking…'}
    </Button>
  );
}
