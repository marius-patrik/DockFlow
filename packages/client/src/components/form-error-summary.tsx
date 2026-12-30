import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';
import { focusFormField } from './focus-form-field';

/**
 * Submit-time error summary (UX phase 30, §18 Forms): every invalid
 * field named with its message, each line a button that focuses the
 * field. Renders nothing for a valid form. Inline errors stay at
 * their fields — this is the overview a failed submit announces.
 */
export function FormErrorSummary({ errors }: { errors: FormFieldError[] }) {
  const { t } = useTranslation();
  if (errors.length === 0) return null;
  return (
    <div
      role="alert"
      className="grid gap-1 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2"
    >
      <p className="text-sm font-medium text-destructive">{t('formErrorSummary')}</p>
      <ul className="grid gap-0.5">
        {errors.map((error) => (
          <li key={error.fieldId}>
            <Button
              variant="destructive"
              size="default"
              type="button"
              className="text-start text-sm text-destructive underline-offset-4 hover:underline focus-visible:outline-(length:--ring-width) focus-visible:outline-ring"
              onClick={() => focusFormField(error.fieldId)}
            >
              {error.label}: {error.message}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
