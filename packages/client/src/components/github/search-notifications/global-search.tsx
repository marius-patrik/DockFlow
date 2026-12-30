import { useQuery } from '@tanstack/react-query';
import { Bookmark, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { GitHubRoute } from '@/lib/github-route';
import {
  GITHUB_SEARCH_TYPES,
  type GitHubSearchType,
  type SavedGitHubSearch,
} from '@/lib/github-search';
import { qualifiersForType } from '@/lib/qualifiers-for-type';
import { useTRPC } from '@/lib/trpc';
import { upsertSavedSearch } from '@/lib/upsert-saved-search';
import { selectClassName } from '../shared';
import { ToggleChips } from '../toggle-chips';
import { loadSavedSearches } from './load-saved-searches';
import {
  QUALIFIER_KEYS,
  SAVED_SEARCHES_KEY,
  SEARCH_TYPE_KEYS,
  type SearchSort,
} from './search-notifications-types';
import { SearchResultRow } from './search-result-row';

export function GlobalSearch({
  initialQuery,
  initialType,
  navigate,
}: {
  initialQuery?: string | undefined;
  initialType?: string | undefined;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const [draft, setDraft] = useState(initialQuery ?? '');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [type, setType] = useState<GitHubSearchType>(
    (GITHUB_SEARCH_TYPES as readonly string[]).includes(initialType ?? '')
      ? (initialType as GitHubSearchType)
      : 'repositories',
  );
  const [sort, setSort] = useState<SearchSort>('best-match');
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState<SavedGitHubSearch[]>(loadSavedSearches);
  const [showHelp, setShowHelp] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const results = useQuery({
    ...trpc.integrations.githubGlobalSearch.queryOptions({
      query,
      type,
      sort,
      order: 'desc',
      page,
      perPage: 30,
    }),
    enabled: query.trim().length > 0,
  });

  const runSearch = (nextQuery: string, nextType: GitHubSearchType) => {
    setDraft(nextQuery);
    setQuery(nextQuery);
    setType(nextType);
    setPage(1);
  };

  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-global-search',
            label: t('repository.globalSearch.aria'),
            value: draft,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const draftError = formErrors[0];
  const validateDraft = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-global-search',
          label: t('repository.globalSearch.aria'),
          value: draft,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) focusFormField(first.fieldId);
    return !first;
  };
  const submitSearch = () => {
    if (validateDraft()) runSearch(draft, type);
  };

  const saveCurrent = () => {
    if (!validateDraft()) return;
    runSearch(draft, type);
    const next = upsertSavedSearch(saved, {
      name: t('repository.globalSearch.savedName', {
        type: t(SEARCH_TYPE_KEYS[type]),
        query: draft.trim(),
      }),
      type,
      query: draft,
    });
    setSaved(next);
    try {
      writeScopedMirror(SAVED_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // storage unavailable; saved list still works for the session
    }
    toast.add({ title: t('repository.globalSearch.savedToast') });
  };

  const removeSaved = (entry: SavedGitHubSearch) => {
    const next = saved.filter((item) => !(item.type === entry.type && item.query === entry.query));
    setSaved(next);
    try {
      writeScopedMirror(SAVED_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-2 border-b p-3">
        <FormErrorSummary errors={formErrors} />
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <span className="grid min-w-0 flex-1 gap-1">
            <label htmlFor="github-global-search" className="text-xs text-muted-foreground">
              {t('repository.globalSearch.aria')}
              <RequiredMark />
            </label>
            <Input
              id="github-global-search"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t('repository.globalSearch.placeholder')}
              aria-required="true"
              aria-invalid={!!draftError}
              aria-describedby={draftError ? 'github-global-search-error' : undefined}
            />
            {draftError ? (
              <span id="github-global-search-error" className="text-xs text-destructive">
                {draftError.message}
              </span>
            ) : null}
          </span>
          <Button type="submit" size="sm" className="h-9 shrink-0">
            <Search className="size-3.5" /> {t('repository.globalSearch.search')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 shrink-0"
            onClick={saveCurrent}
          >
            <Bookmark className="size-3.5" /> {t('repository.globalSearch.save')}
          </Button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChips
            ariaLabel={t('repository.globalSearch.typeAria')}
            value={type}
            options={GITHUB_SEARCH_TYPES.map(
              (value) => [value, t(SEARCH_TYPE_KEYS[value])] as [GitHubSearchType, string],
            )}
            onChange={(value) => runSearch(draft, value)}
          />
          <select
            aria-label={t('repository.globalSearch.sortAria')}
            className={selectClassName}
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SearchSort);
              setPage(1);
            }}
          >
            <option value="best-match">{t('repository.globalSearch.sortBestMatch')}</option>
            <option value="updated">{t('repository.globalSearch.sortUpdated')}</option>
            <option value="created">{t('repository.globalSearch.sortCreated')}</option>
            <option value="stars">{t('repository.globalSearch.sortStars')}</option>
            <option value="forks">{t('repository.globalSearch.sortForks')}</option>
            <option value="comments">{t('repository.globalSearch.sortComments')}</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5 text-xs"
            onClick={() => setShowHelp((value) => !value)}
          >
            {showHelp
              ? t('repository.globalSearch.hideSyntaxHelp')
              : t('repository.globalSearch.syntaxHelp')}
          </Button>
        </div>
        {showHelp ? (
          <div className="grid gap-1 rounded-md border p-2 text-xs sm:grid-cols-2">
            {qualifiersForType(type).map((entry) => (
              <Button
                variant="ghost"
                size="default"
                key={entry.qualifier}
                type="button"
                className="flex min-w-0 gap-2 rounded px-1 py-0.5 text-start hover:bg-accent"
                onClick={() =>
                  setDraft((value) => `${value} ${entry.qualifier.split(' / ')[0]}`.trim())
                }
              >
                <code className="shrink-0 font-medium">{entry.qualifier}</code>
                <span className="truncate text-muted-foreground">
                  {QUALIFIER_KEYS[entry.qualifier]
                    ? t(QUALIFIER_KEYS[entry.qualifier] as string)
                    : entry.description}
                </span>
              </Button>
            ))}
          </div>
        ) : null}
        {saved.length ? (
          <div className="flex flex-wrap gap-1">
            {saved.map((entry) => (
              <span
                key={`${entry.type}:${entry.query}`}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
              >
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="max-w-56 truncate hover:underline"
                  onClick={() => runSearch(entry.query, entry.type)}
                >
                  {entry.name}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  aria-label={t('repository.globalSearch.removeSaved', { name: entry.name })}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => removeSaved(entry)}
                >
                  ×
                </Button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {!query.trim() ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.globalSearch.intro')}
            </p>
          ) : results.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : results.isError ? (
            <PanelError title={t('repository.globalSearch.failed')} error={results.error} />
          ) : results.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.globalSearch.noResults', { query })}
            </p>
          ) : (
            <>
              <p className="px-2 py-1 text-xs text-muted-foreground">
                {t('repository.globalSearch.resultsCount', {
                  count: results.data.total,
                })}
                {results.data.incomplete ? t('repository.globalSearch.incomplete') : ''}
              </p>
              {results.data.items.map((item) => (
                <SearchResultRow key={item.id} item={item} navigate={navigate} />
              ))}
              <div className="flex items-center gap-2 px-2 py-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  {t('repository.globalSearch.previous')}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {t('repository.globalSearch.page', { page })}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page * 30 >= Math.min(results.data.total, 1000)}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {t('repository.globalSearch.next')}
                </Button>
              </div>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
