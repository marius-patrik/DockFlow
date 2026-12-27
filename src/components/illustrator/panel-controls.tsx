/** Shared inspector controls for the Vector side panels. */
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
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        step={step}
        defaultValue={value}
        key={value}
        className="w-20 rounded border bg-transparent px-1 py-0.5 text-right"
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
