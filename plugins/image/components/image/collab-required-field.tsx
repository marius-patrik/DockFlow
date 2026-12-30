import { FormErrorSummary, RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import type { FormFieldError } from '@dockflow/lib/form-errors/form-error-types';
import type { ReactNode } from 'react';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';

const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/**
 * One required text field in the image collaboration section (UX
 * phase 57): visible label, error summary + inline error after a
 * failed submit, Enter shares the button's submit path. Trailing
 * controls (role select, submit button) render in the field row.
 */
export function CollabRequiredField({
  id,
  label,
  value,
  onChange,
  onSubmit,
  errors,
  placeholder,
  inputClassName,
  before,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  errors: FormFieldError[];
  placeholder: string;
  inputClassName?: string;
  before?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <label htmlFor={id} className={labelCls}>
        {label}
        <RequiredMark />
      </label>
      <FormErrorSummary errors={errors} />
      <div className={rowCls}>
        {before}
        <input
          id={id}
          className={inputClassName ? `${inputCls} ${inputClassName}` : inputCls}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSubmit();
          }}
          aria-required="true"
          aria-invalid={errors.length > 0}
          aria-describedby={errors.length > 0 ? `${id}-error` : undefined}
        />
        {children}
      </div>
      {errors.length > 0 && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {errors[0]?.message}
        </p>
      )}
    </>
  );
}
