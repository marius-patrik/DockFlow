import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
export function Sel({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <ChoiceSelect
        value={value}
        className="max-w-36 rounded border bg-transparent px-1 py-0.5"
        onValueChange={(e) => onChange(e)}
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );
}
