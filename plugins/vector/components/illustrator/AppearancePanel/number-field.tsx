import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { useId } from 'react';

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        className="h-7 w-16 px-1 text-xs"
        value={Math.round(value * 100) / 100}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={onChange}
      />
    </label>
  );
}
