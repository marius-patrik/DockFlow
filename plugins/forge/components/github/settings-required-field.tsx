import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { Input } from '@dockflow/lib/components/ui/input';

/** Labelled required text field with inline error (UX wave 16). */
export function SettingsRequiredField({
  id,
  label,
  value,
  onChange,
  onEnter,
  placeholder,
  error,
  type,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onEnter: () => void;
  placeholder?: string;
  error?: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        <RequiredMark />
      </label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onEnter();
        }}
        aria-required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={className ?? 'h-7'}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
