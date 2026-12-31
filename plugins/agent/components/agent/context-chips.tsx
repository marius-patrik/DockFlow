import { X } from '@dockflow/lib/components/AnimatedIcon';
import { Button } from '@dockflow/lib/components/ui/button';
import { renderContextItems, useContextBus } from '@dockflow/lib/context-bus';
import { useEffect, useState } from 'react';

/** Context-bus chips: label, kind, remove, expand exact rendered preview. */
export function ContextChips() {
  const chips = useContextBus((state) => state.chips);
  const removeChip = useContextBus((state) => state.removeChip);
  const hydrateChips = useContextBus((state) => state.hydrateChips);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Chips persist per account like the draft text: restore on mount
  // so panel close / reload never silently drops attached context.
  useEffect(() => hydrateChips(), [hydrateChips]);
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5 pb-1.5">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip.id}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 py-1 pe-1 ps-2 text-xs"
          >
            <Button
              variant="plain"
              size="none"
              type="button"
              className="max-w-52 truncate"
              onClick={() => setExpanded(expanded === chip.id ? null : chip.id)}
            >
              {chip.label} <span className="text-muted-foreground">[{chip.kind}]</span>
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={`Remove ${chip.label}`}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => removeChip(chip.id)}
            >
              <X className="size-3.5" />
            </Button>
          </span>
        ))}
      </div>
      {expanded ? (
        <pre className="max-h-48 overflow-auto rounded-md border border-border bg-muted/30 p-2 text-caption whitespace-pre-wrap">
          {renderContextItems(chips.filter((chip) => chip.id === expanded))}
        </pre>
      ) : null}
    </div>
  );
}
