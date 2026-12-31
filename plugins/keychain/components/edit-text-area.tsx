import { Label } from '@dockflow/lib/components/ui/label';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { cn } from 'cn';
import { useId } from 'react';

export function EditTextArea({
  label,
  value,
  onChange,
  rows = 4,
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  mono?: boolean;
}) {
  const fieldId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={fieldId} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Textarea
        id={fieldId}
        value={value}
        rows={rows}
        className={cn('text-sm', mono && 'font-mono text-sm')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
