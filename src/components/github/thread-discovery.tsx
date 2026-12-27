import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { GitHubTemplate, TemplateField } from '@/lib/github-thread-discovery';
import { selectClassName } from './shared';

/**
 * Issue/PR filter bar + template form fields (parity slice 14).
 * Structured filters compile server-side to GitHub search syntax; the
 * search box itself accepts raw qualifiers (label:, author:, …).
 */

export interface ThreadFilterValue {
  query: string;
  label: string;
  author: string;
  assignee: string;
  mentioned: string;
  milestone: string;
  reviewer: string;
  draft: '' | 'true' | 'false';
}

export const EMPTY_THREAD_FILTERS: ThreadFilterValue = {
  query: '',
  label: '',
  author: '',
  assignee: '',
  mentioned: '',
  milestone: '',
  reviewer: '',
  draft: '',
};

export function ThreadFilterBar({
  kind,
  value,
  onApply,
}: {
  kind: 'issue' | 'pull';
  value: ThreadFilterValue;
  onApply: (value: ThreadFilterValue) => void;
}) {
  const [draft, setDraft] = useState(value);
  const field = (key: keyof ThreadFilterValue, placeholder: string, label: string) => (
    <Input
      aria-label={label}
      className="h-7 w-32 text-xs"
      placeholder={placeholder}
      value={draft[key]}
      onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      onKeyDown={(event) => event.key === 'Enter' && onApply(draft)}
    />
  );
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
      <Input
        aria-label="Search syntax"
        className="h-7 min-w-44 flex-1 text-xs"
        placeholder={
          kind === 'issue'
            ? 'Search syntax — e.g. crash label:bug author:mona'
            : 'Search syntax — e.g. fix review-requested:mona draft:false'
        }
        value={draft.query}
        onChange={(event) => setDraft({ ...draft, query: event.target.value })}
        onKeyDown={(event) => event.key === 'Enter' && onApply(draft)}
      />
      {field('label', 'Label', 'Label filter')}
      {field('author', 'Author', 'Author filter')}
      {field('assignee', 'Assignee', 'Assignee filter')}
      {kind === 'issue'
        ? field('mentioned', 'Mentioned', 'Mentioned filter')
        : field('reviewer', 'Reviewer', 'Reviewer filter')}
      {field('milestone', 'Milestone', 'Milestone filter')}
      {kind === 'pull' ? (
        <select
          aria-label="Draft filter"
          className={selectClassName}
          value={draft.draft}
          onChange={(event) =>
            setDraft({ ...draft, draft: event.target.value as ThreadFilterValue['draft'] })
          }
        >
          <option value="">Draft: all</option>
          <option value="true">Draft only</option>
          <option value="false">Ready only</option>
        </select>
      ) : null}
      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onApply(draft)}>
        Filter
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 text-xs"
        onClick={() => {
          setDraft(EMPTY_THREAD_FILTERS);
          onApply(EMPTY_THREAD_FILTERS);
        }}
      >
        Clear
      </Button>
    </div>
  );
}

function FormField({
  field,
  value,
  onChange,
}: {
  field: TemplateField;
  value: string | string[];
  onChange: (value: string | string[]) => void;
}) {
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
        <span className="text-[11px] text-muted-foreground">{field.description}</span>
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
          {field.multiple ? null : <option value="">Select…</option>}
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
    <div className="grid max-h-72 gap-2 overflow-y-auto pr-1">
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
