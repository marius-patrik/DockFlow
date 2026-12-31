import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
export const selectClass =
  'h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs';
export const labelClass = 'flex items-center justify-between gap-2 text-xs text-muted-foreground';

export function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className={labelClass}>
      <span className="w-24 shrink-0">{label}</span>
      <input
        type="range"
        className="min-w-0 flex-1"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="w-14 text-end tabular-nums">
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
        {unit ?? ''}
      </span>
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <Checkbox checked={checked} onCheckedChange={(event) => onChange(event)} />
      {label}
    </label>
  );
}

export type SinkElement = HTMLMediaElement & { setSinkId?: (deviceId: string) => Promise<void> };
