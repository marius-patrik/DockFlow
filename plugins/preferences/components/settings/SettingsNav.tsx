import { Button } from '@dockflow/lib/components/ui/button';
import { cn } from 'cn';

export interface SettingsNavItem {
  id: string;
  label: string;
  group: string;
  modifiedCount?: number;
  active: boolean;
  onSelect: () => void;
  prefetch?: () => void;
}

/** Settings section navigation: grouped items with modified-count badges. */
export function SettingsNav({ items }: { items: SettingsNavItem[] }) {
  const navItems = items;
  return (
    <nav
      aria-label="Settings sections"
      className="flex w-(--settings-nav-width) shrink-0 flex-col items-stretch justify-start gap-0.5 overflow-y-auto border-e border-border p-2 text-start"
    >
      {navItems.map((item, index) => (
        <div key={item.id} className="contents">
          {item.group !== navItems[index - 1]?.group ? (
            <p
              className={cn(
                'w-full px-2 pb-1 text-start text-caption font-medium tracking-wide text-muted-foreground uppercase',
                index > 0 && 'pt-3',
              )}
            >
              {item.group}
            </p>
          ) : null}
          <Button
            variant="row"
            size="none"
            type="button"
            aria-current={item.active || undefined}
            className={cn(
              'flex w-full items-center justify-start gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
              // Active fill/weight/colour come from the one highlight
              // token via aria-current (index.css highlight system).
              !item.active && 'text-muted-foreground',
            )}
            onClick={item.onSelect}
            onMouseEnter={item.prefetch}
            onFocus={item.prefetch}
          >
            <span className="min-w-0 flex-1 truncate text-start">{item.label}</span>
            {item.modifiedCount ? (
              <span
                role="img"
                className="shrink-0 rounded-full bg-primary/15 px-1.5 text-caption font-medium text-primary"
                aria-label={`${item.modifiedCount} modified`}
              >
                {item.modifiedCount}
              </span>
            ) : null}
          </Button>
        </div>
      ))}
    </nav>
  );
}
