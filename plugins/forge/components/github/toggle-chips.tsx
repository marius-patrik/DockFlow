import { Button } from '@dockflow/lib/components/ui/button';
import { cn } from 'cn';

/** Segmented toggle used for list filters (own/starred, alert kinds, …). */
export function ToggleChips<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<[T, string]>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <fieldset className="flex flex-wrap items-center gap-1" aria-label={ariaLabel}>
      {options.map(([option, label]) => (
        <Button
          variant="secondary"
          size="sm"
          key={option}
          type="button"
          data-highlight-active={value === option || undefined}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            'rounded-md px-2 py-1 text-xs hover:bg-accent',
            value === option ? 'font-medium' : 'text-muted-foreground',
          )}
        >
          {label}
        </Button>
      ))}
    </fieldset>
  );
}
