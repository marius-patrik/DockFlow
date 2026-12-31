import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { cn } from 'cn';
import { useId } from 'react';

/** Editable labelled input (editor form). */
export function EditField({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  mono = false,
  autoComplete,
  id,
  required = false,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string | undefined;
  placeholder?: string | undefined;
  mono?: boolean | undefined;
  autoComplete?: string | undefined;
  id?: string | undefined;
  required?: boolean | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
}) {
  // Every visible label is associated with its control: callers may
  // pin an id (form-error focus), otherwise one is generated here so
  // no call site can render an unassociated label.
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={fieldId} className="text-xs text-muted-foreground">
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <Input
        id={fieldId}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn('h-8 text-sm', mono && 'font-mono text-sm')}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
