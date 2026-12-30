import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import {
  parseSavedThreadFilters,
  SAVED_THREAD_FILTERS_KEY,
  type SavedThreadFilter,
  type ThreadFilterFields,
} from '@dockflow/lib/panel-ux/parse-saved-thread-filters';
import { removeSavedThreadFilter } from '@dockflow/lib/panel-ux/remove-saved-thread-filter';
import { upsertSavedThreadFilter } from '@dockflow/lib/panel-ux/upsert-saved-thread-filter';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GitHubTemplate, TemplateField } from '../../functions/github-thread-discovery';
import { selectClassName } from './shared';

/**
 * Issue/PR filter bar + template form fields (parity slice 14).
 * Structured filters compile server-side to GitHub search syntax; the
 * search box itself accepts raw qualifiers (label:, author:, …).
 */

export type ThreadFilterValue = ThreadFilterFields;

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
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState<SavedThreadFilter[]>(() =>
    parseSavedThreadFilters(readScopedMirror(SAVED_THREAD_FILTERS_KEY), kind),
  );
  const [savedName, setSavedName] = useState('');
  const persist = (next: SavedThreadFilter[]) => {
    setSaved(next);
    const other = parseSavedThreadFilters(
      readScopedMirror(SAVED_THREAD_FILTERS_KEY),
      kind === 'issue' ? 'pull' : 'issue',
    );
    writeScopedMirror(SAVED_THREAD_FILTERS_KEY, JSON.stringify([...next, ...other]));
  };
  const saveCurrent = () => {
    const derived =
      draft.query.trim() || draft.label.trim() || draft.author.trim() || draft.assignee.trim();
    const name =
      savedName.trim() || derived || `${t('repository.filterBar.saved')} ${saved.length + 1}`;
    persist(upsertSavedThreadFilter(saved, { name, kind, value: draft }));
    setSavedName('');
  };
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
        aria-label={t('repository.filterBar.searchSyntax')}
        className="h-7 min-w-44 flex-1 text-xs"
        placeholder={
          kind === 'issue'
            ? t('repository.filterBar.issuePlaceholder')
            : t('repository.filterBar.pullPlaceholder')
        }
        value={draft.query}
        onChange={(event) => setDraft({ ...draft, query: event.target.value })}
        onKeyDown={(event) => event.key === 'Enter' && onApply(draft)}
      />
      {field('label', t('repository.filterBar.label'), t('repository.filterBar.labelFilter'))}
      {field('author', t('repository.filterBar.author'), t('repository.filterBar.authorFilter'))}
      {field(
        'assignee',
        t('repository.filterBar.assignee'),
        t('repository.filterBar.assigneeFilter'),
      )}
      {kind === 'issue'
        ? field(
            'mentioned',
            t('repository.filterBar.mentioned'),
            t('repository.filterBar.mentionedFilter'),
          )
        : field(
            'reviewer',
            t('repository.filterBar.reviewer'),
            t('repository.filterBar.reviewerFilter'),
          )}
      {field(
        'milestone',
        t('repository.filterBar.milestone'),
        t('repository.filterBar.milestoneFilter'),
      )}
      {kind === 'pull' ? (
        <select
          aria-label={t('repository.filterBar.draftFilter')}
          className={selectClassName}
          value={draft.draft}
          onChange={(event) =>
            setDraft({ ...draft, draft: event.target.value as ThreadFilterValue['draft'] })
          }
        >
          <option value="">{t('repository.filterBar.draftAny')}</option>
          <option value="true">{t('repository.filterBar.draftOnly')}</option>
          <option value="false">{t('repository.filterBar.readyOnly')}</option>
        </select>
      ) : null}
      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onApply(draft)}>
        {t('repository.filterBar.filter')}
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
        {t('repository.filterBar.clear')}
      </Button>
      {saved.length > 0 ? (
        <select
          aria-label={t('repository.filterBar.saved')}
          className={selectClassName}
          value=""
          onChange={(event) => {
            const entry = saved.find((filter) => filter.name === event.target.value);
            if (entry) {
              setDraft(entry.value);
              onApply(entry.value);
            }
          }}
        >
          <option value="">{t('repository.filterBar.saved')}</option>
          {saved.map((filter) => (
            <option key={filter.name} value={filter.name}>
              {filter.name}
            </option>
          ))}
        </select>
      ) : null}
      <Input
        aria-label={t('repository.filterBar.filterName')}
        className="h-7 w-32 text-xs"
        placeholder={t('repository.filterBar.filterName')}
        value={savedName}
        onChange={(event) => setSavedName(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && saveCurrent()}
      />
      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={saveCurrent}>
        {t('repository.filterBar.saveFilter')}
      </Button>
      {saved.length > 0 ? (
        <select
          aria-label={t('repository.filterBar.deleteSaved')}
          className={selectClassName}
          value=""
          onChange={(event) => {
            if (event.target.value) {
              persist(removeSavedThreadFilter(saved, kind, event.target.value));
            }
          }}
        >
          <option value="">{t('repository.filterBar.deleteSaved')}</option>
          {saved.map((filter) => (
            <option key={filter.name} value={filter.name}>
              {filter.name}
            </option>
          ))}
        </select>
      ) : null}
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
