import { useQuery } from '@tanstack/react-query';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import type { StatusElementProps } from './status-elements';
import { statusButtonClass } from './status-elements-status-button-class';

/**
 * Problems count (errors / warnings across LSP sessions); click opens
 * the Problems panel. General shell element — any profile can place it.
 */
export function ProblemsStatusElement({ region }: StatusElementProps) {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const servers = useQuery({
    ...trpc.lsp.servers.queryOptions(),
    enabled: Boolean(session),
    refetchInterval: 5000,
  });
  const totals = (servers.data?.servers ?? []).reduce(
    (sum, server) => ({
      errors: sum.errors + server.diagnostics.errors,
      warnings: sum.warnings + server.diagnostics.warnings,
    }),
    { errors: 0, warnings: 0 },
  );
  return (
    <Tip content="Problems">
      <Button
        variant="ghost"
        size="default"
        type="button"
        onClick={() => openPanel('problems')}
        className={statusButtonClass(region)}
      >
        <CircleAlert className="size-3.5 shrink-0" />
        {totals.errors}
        <TriangleAlert className="size-3.5 shrink-0" />
        {totals.warnings}
      </Button>
    </Tip>
  );
}
