/** Shared inspector controls for the Vector side panels. */
import { useId } from 'react';
import { NumericInput } from '@/components/NumericInput';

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
  min?: number;
  max?: number;
  unit?: string;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        aria-label={label}
        value={value}
        step={step}
        min={min}
        max={max}
        unit={unit}
        className="h-7 w-20 px-1 py-0.5 text-right text-xs"
        onChange={onCommit}
      />
    </label>
  );
}

export function Sel<T extends string>({
  label,
  value,
  options,
  onCommit,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onCommit: (v: T) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        className="w-32 rounded border bg-transparent px-1 py-0.5"
        onChange={(e) => onCommit(e.target.value as T)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export const panelSection = 'space-y-2 p-3';
export const panelHeading = 'text-xs font-semibold tracking-wide text-muted-foreground uppercase';
