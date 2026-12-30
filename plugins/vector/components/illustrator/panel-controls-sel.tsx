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
      <select
        value={value}
        className="w-32 min-w-0 shrink rounded-(--inspector-control-radius) border bg-transparent px-1 py-0.5"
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
