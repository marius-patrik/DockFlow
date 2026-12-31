import type { ToolbarAction } from '@/lib/toolbar';

/** Label plus the disabled reason, when the action explains itself. */
export function ActionLabel({ item }: { item: ToolbarAction }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.disabled && item.disabledReason ? (
        <span className="max-w-44 truncate text-xs text-muted-foreground">
          {item.disabledReason}
        </span>
      ) : null}
    </>
  );
}
