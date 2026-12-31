import { Check } from '@dockflow/lib/components/AnimatedIcon';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { Circle, ListTodo, LoaderCircle } from 'lucide-react';
import { asRecord } from './message-view-as-record';
import { asString } from './message-view-as-string';

export function AcpPlanPart({ entries }: { entries: unknown }) {
  const list = Array.isArray(entries) ? entries.map(asRecord) : [];
  if (list.length === 0) return null;
  return (
    <div className="rounded-md border border-border/70 bg-muted/30 px-3 py-2">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <ListTodo className="size-3.5" /> Plan
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {withContentKeys(list, (entry) => asString(entry.content) ?? '').map(
          ({ key, item: entry }) => (
            <li key={key} className="flex items-start gap-2">
              {entry.status === 'completed' ? (
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
              ) : entry.status === 'in_progress' ? (
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
              )}
              <span
                className={entry.status === 'completed' ? 'text-muted-foreground line-through' : ''}
              >
                {asString(entry.content) ?? ''}
                {asString(entry.priority) && entry.priority !== 'medium' ? (
                  <span className="ms-1.5 text-xs text-muted-foreground">
                    ({String(entry.priority)})
                  </span>
                ) : null}
              </span>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
