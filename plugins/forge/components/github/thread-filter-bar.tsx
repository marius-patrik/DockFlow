import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  parseSavedThreadFilters,
  SAVED_THREAD_FILTERS_KEY,
  type SavedThreadFilter,
} from '@dockflow/lib/panel-ux/parse-saved-thread-filters';
import { removeSavedThreadFilter } from '@dockflow/lib/panel-ux/remove-saved-thread-filter';
import { upsertSavedThreadFilter } from '@dockflow/lib/panel-ux/upsert-saved-thread-filter';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { selectClassName } from './shared';
import { EMPTY_THREAD_FILTERS, type ThreadFilterValue } from './thread-discovery';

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
        <ChoiceSelect
          aria-label={t('repository.filterBar.draftFilter')}
          className={selectClassName}
          value={draft.draft}
          onValueChange={(event) =>
            setDraft({ ...draft, draft: event as ThreadFilterValue['draft'] })
          }
        >
          <option value="">{t('repository.filterBar.draftAny')}</option>
          <option value="true">{t('repository.filterBar.draftOnly')}</option>
          <option value="false">{t('repository.filterBar.readyOnly')}</option>
        </ChoiceSelect>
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
        <ChoiceSelect
          aria-label={t('repository.filterBar.saved')}
          className={selectClassName}
          value=""
          onValueChange={(event) => {
            const entry = saved.find((filter) => filter.name === event);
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
        </ChoiceSelect>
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
        <ChoiceSelect
          aria-label={t('repository.filterBar.deleteSaved')}
          className={selectClassName}
          value=""
          onValueChange={(event) => {
            if (event) {
              persist(removeSavedThreadFilter(saved, kind, event));
            }
          }}
        >
          <option value="">{t('repository.filterBar.deleteSaved')}</option>
          {saved.map((filter) => (
            <option key={filter.name} value={filter.name}>
              {filter.name}
            </option>
          ))}
        </ChoiceSelect>
      ) : null}
    </div>
  );
}
