import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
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
