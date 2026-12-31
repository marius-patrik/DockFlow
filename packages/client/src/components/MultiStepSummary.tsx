import { flowSummaryRows } from '@/lib/multi-step-flow/flow-summary-rows';

/**
 * Shared summarise-before-commit box (UX §18): the consequences of
 * the committing action, listed before the button that commits.
 */
export function MultiStepSummary({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; value: string | null | undefined }>;
}) {
  const summary = flowSummaryRows(rows);
  if (summary.length === 0) return null;
  return (
    <div className="grid gap-1.5 rounded-md border p-3">
      <p className="text-sm font-medium">{title}</p>
      <dl className="grid gap-1 text-sm">
        {summary.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-end font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell closure enabling forge/GitHub extraction). Import from
 * '@dockflow/lib/components/MultiStepSummary' in new code. */
export * from '@dockflow/lib/components/MultiStepSummary';
