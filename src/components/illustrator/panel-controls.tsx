/** Shared inspector controls for the Vector side panels. */
import { useId } from 'react';
import { NumericInput } from '@/components/NumericInput';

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
  min?: number;
  max?: number;
  unit?: string;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
    <label className="flex items-center justify-between gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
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
        defaultValue={value}
        key={value}
        className="w-20 rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5 text-right"
        onBlur={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v !== value) onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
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
    <label className="flex items-center justify-between gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
      <span className="text-muted-foreground">{label}</span>
      <select
        value={value}
        className="w-32 rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5"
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

export const panelSection = 'space-y-(--inspector-section-gap) p-(--inspector-section-padding)';
export const panelHeading =
  'text-(length:--inspector-section-header-font-size) [font-weight:var(--inspector-section-header-font-weight)] [letter-spacing:var(--inspector-section-header-letter-spacing)] text-(color:--inspector-section-header-color) [text-transform:var(--inspector-section-header-transform)]';
