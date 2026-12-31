import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from 'cn';
import type * as React from 'react';
import { useId } from 'react';
import { placeholderAriaLabel } from '../../microcopy/placeholder-aria-label';

function Textarea({
  className,
  id,
  placeholder,
  persistentLabel,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: React.ComponentProps<'textarea'> & {
  /**
   * Visible label that persists above the field (UX §4): form fields
   * pass this so the placeholder stays an example, never the only
   * label.
   */
  persistentLabel?: string | undefined;
}) {
  const generatedId = useId();
  const fieldId = id ?? (persistentLabel ? generatedId : undefined);
  // Same placeholder rule as Input (UX §4): placeholder-only fields
  // keep a persistent accessible name; explicit/id naming wins.
  const derivedLabel = placeholderAriaLabel({
    placeholder,
    ariaLabel,
    ariaLabelledBy,
    id: fieldId,
  });
  // Base UI has no Textarea primitive: its Input primitive rendered
  // as a textarea is the building block, so field wiring, validation
  // state and disabled/read-only handling come from Base UI, not a
  // hand-rolled native element.
  const field = (
    <InputPrimitive
      render={<textarea />}
      data-slot="textarea"
      id={fieldId}
      placeholder={placeholder}
      aria-label={ariaLabel ?? derivedLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-(--input-radius) border border-input bg-transparent px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-(length:--ring-width) aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
        className,
      )}
      {...(props as React.ComponentProps<typeof InputPrimitive>)}
    />
  );
  if (!persistentLabel) return field;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <label htmlFor={fieldId} className="text-xs font-medium text-muted-foreground">
        {persistentLabel}
      </label>
      {field}
    </span>
  );
}

export { Textarea };
