import { cn } from 'cn';
import type * as React from 'react';
import { placeholderAriaLabel } from '@/lib/microcopy/placeholder-aria-label';

function Textarea({
  className,
  id,
  placeholder,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: React.ComponentProps<'textarea'>) {
  // Same placeholder rule as Input (UX §4): placeholder-only fields
  // keep a persistent accessible name; explicit/id naming wins.
  const derivedLabel = placeholderAriaLabel({ placeholder, ariaLabel, ariaLabelledBy, id });
  return (
    <textarea
      data-slot="textarea"
      id={id}
      placeholder={placeholder}
      aria-label={ariaLabel ?? derivedLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        'flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
