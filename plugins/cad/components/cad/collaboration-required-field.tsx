import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { Input } from '@dockflow/lib/components/ui/input';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';

/** Labelled required text field with inline error (UX wave 21). */
export function CollaborationRequiredField({
  id,
  label,
  value,
  placeholder,
  errors,
  onChange,
  onEnter,
  className,
  type,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  errors: FormFieldError[];
  onChange: (value: string) => void;
  onEnter: () => void;
  className?: string;
  type?: string;
}) {
  const error = errors.find((entry) => entry.fieldId === id);
  return (
    <label className="flex flex-1 flex-col gap-0.5 text-xs" htmlFor={id}>
      <span>
        {label}
        <RequiredMark />
      </span>
      <Input
        id={id}
        type={type}
        className={className ?? 'h-7 text-xs'}
        value={value}
        placeholder={placeholder}
        aria-required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onEnter();
        }}
      />
      {error ? (
        <span id={`${id}-error`} className="text-destructive">
          {error.message}
        </span>
      ) : null}
    </label>
  );
}
