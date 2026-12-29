import { Input as InputPrimitive } from '@base-ui/react/input';
import { cn } from 'cn';
import type * as React from 'react';
import { useId } from 'react';
import { resolveInputAttributes } from '@/lib/input-attributes/resolve-input-attributes';
import { placeholderAriaLabel } from '@/lib/microcopy/placeholder-aria-label';

function Input({
  className,
  type,
  name,
  id,
  placeholder,
  persistentLabel,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: React.ComponentProps<'input'> & {
  /**
   * Visible label that persists above the field (UX §4): form fields
   * pass this so the placeholder stays an example, never the only
   * label. Dense toolbar/search fields omit it and keep the
   * placeholder-derived accessible name instead.
   */
  persistentLabel?: string | undefined;
}) {
  // Keyboard/autofill defaults by field kind (UX phase 29): email,
  // URL, search and number fields get the right touch keyboard,
  // code-like fields skip capitalise/autocorrect/spellcheck, and
  // identity fields earn their autocomplete token. Defaults spread
  // first — every explicit caller attribute wins.
  const defaults = resolveInputAttributes({ type, name, id });
  const generatedId = useId();
  const fieldId = id ?? (persistentLabel ? generatedId : undefined);
  // Placeholder is never the only label (UX §4): a field named only
  // by its placeholder keeps that name for assistive tech once
  // typing hides the placeholder. Explicit names and id-labelled
  // fields resolve undefined and keep their own naming.
  const derivedLabel = placeholderAriaLabel({
    placeholder,
    ariaLabel,
    ariaLabelledBy,
    id: fieldId,
  });
  const field = (
    <InputPrimitive
      type={type}
      name={name}
      id={fieldId}
      placeholder={placeholder}
      aria-label={ariaLabel ?? derivedLabel}
      aria-labelledby={ariaLabelledBy}
      data-slot="input"
      className={cn(
        'h-8 w-full min-w-0 rounded-(--input-radius) border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-(length:--ring-width) aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
        className,
      )}
      {...defaults}
      {...props}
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

export { Input };
