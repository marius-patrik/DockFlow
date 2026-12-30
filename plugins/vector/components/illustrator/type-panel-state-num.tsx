import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { useId } from 'react';

export function Num({
  label,
  value,
  step = 1,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number | undefined;
  onCommit: (v: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <NumericInput
        id={id}
        aria-label={label}
        step={step}
        value={value}
        className="h-7 w-20 px-1 py-0.5 text-right text-xs"
        onChange={(v) => {
          if (v !== value) onCommit(v);
        }}
      />
    </label>
  );
}
