import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
export function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-(--inspector-row-gap) text-(length:--inspector-label-font-size)">
      <Checkbox checked={value} onCheckedChange={(e) => onChange(e)} />
      {label}
    </label>
  );
}
