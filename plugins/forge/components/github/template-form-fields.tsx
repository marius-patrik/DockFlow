import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useTranslation } from 'react-i18next';
import type { GitHubTemplate, TemplateField } from '../../functions/github-thread-discovery';
import { selectClassName } from './shared';

function FormField({
  field,
  value,
  onChange,
}: {
  field: TemplateField;
  value: string | string[];
  onChange: (value: string | string[]) => void;
}) {
  const { t } = useTranslation();
  if (field.type === 'markdown') {
    return <p className="whitespace-pre-wrap text-xs text-muted-foreground">{field.label}</p>;
  }
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  return (
    <div className="grid gap-1">
      <span className="text-xs font-medium">
        {field.label}
        {field.required ? <span className="text-destructive"> *</span> : null}
      </span>
      {field.description ? (
        <span className="text-caption text-muted-foreground">{field.description}</span>
      ) : null}
      {field.type === 'textarea' ? (
        <Textarea
          aria-label={field.label}
          placeholder={field.placeholder}
          rows={4}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.type === 'dropdown' ? (
        <select
          aria-label={field.label}
          className={selectClassName}
          multiple={field.multiple}
          value={field.multiple ? selected : (selected[0] ?? '')}
          onChange={(event) =>
            onChange(
              field.multiple
                ? [...event.target.selectedOptions].map((option) => option.value)
                : event.target.value,
            )
          }
        >
          {field.multiple ? null : <option value="">{t('repository.filterBar.select')}</option>}
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : field.type === 'checkboxes' ? (
        <div className="grid gap-1">
          {field.options.map((option) => (
            <label key={option} className="flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={selected.includes(option)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...selected, option]
                      : selected.filter((entry) => entry !== option),
                  )
                }
              />
              {option}
            </label>
          ))}
        </div>
      ) : (
        <Input
          aria-label={field.label}
          placeholder={field.placeholder}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

/** Issue-form fields for the chosen template. */
export function TemplateFormFields({
  template,
  values,
  onChange,
}: {
  template: GitHubTemplate;
  values: Record<string, string | string[]>;
  onChange: (values: Record<string, string | string[]>) => void;
}) {
  return (
    <div className="grid max-h-72 gap-2 overflow-y-auto pe-1">
      {template.fields.map((field) => (
        <FormField
          key={field.id}
          field={field}
          value={values[field.id] ?? (field.type === 'checkboxes' || field.multiple ? [] : '')}
          onChange={(value) => onChange({ ...values, [field.id]: value })}
        />
      ))}
    </div>
  );
}
