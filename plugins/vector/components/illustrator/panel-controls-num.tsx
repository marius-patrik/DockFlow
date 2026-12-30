import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { useId } from 'react';

/**
 * Shared inspector controls for the Vector side panels. Section, heading
 * and row styling come from the `--inspector-*` theme vars
 * (STYLING-ENGINE §V) so every editor panel's inspector restyles as
 * profile data; defaults reproduce stock.
 */
export function Num({
  label,
  value,
  step = 1,
  min,
  max,
  unit,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number | undefined;
  min?: number | undefined;
  max?: number | undefined;
  unit?: string | undefined;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex items-center justify-between gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)"
    >
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        aria-label={label}
        value={value}
        step={step}
        min={min}
        max={max}
        unit={unit}
        className="h-7 w-20 shrink-0 rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5 text-right text-xs"
        onChange={onCommit}
      />
    </label>
  );
}
