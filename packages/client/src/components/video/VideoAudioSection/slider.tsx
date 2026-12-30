import { labelClass } from './part-01';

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
      <span className="w-14 text-right tabular-nums">
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
        {unit ?? ''}
      </span>
    </label>
  );
}
