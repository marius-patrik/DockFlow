import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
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
        className="h-7 w-20 shrink-0 rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5 text-end text-xs"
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
    <label className="flex items-center justify-between gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{label}</span>
      <ChoiceSelect
        value={value}
        className="w-32 min-w-0 shrink rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5"
        onValueChange={(e) => onCommit(e as T)}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );
}

export const panelSection = 'space-y-(--inspector-section-gap) p-(--inspector-section-padding)';
export const panelHeading =
  'text-(length:--inspector-section-header-font-size) [font-weight:var(--inspector-section-header-font-weight)] [letter-spacing:var(--inspector-section-header-letter-spacing)] text-(color:--inspector-section-header-color) [text-transform:var(--inspector-section-header-transform)]';
