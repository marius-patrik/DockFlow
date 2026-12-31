import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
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
