import { useMutation, useQuery } from '@tanstack/react-query';
import { KanbanSquare, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { PanelError } from '@/components/panel-error';
import { RequiredMark } from '@/components/required-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { ToggleChips } from './toggle-chips';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

/** GitHub Projects list for viewer/owner/repo scopes (parity slice 11). */

type Navigate = (route: GitHubRoute) => void;
type Scope = 'viewer' | 'owner' | 'repo';

function splitFullName(fullName: string): { owner: string; repo: string } | null {
  const [owner, repo] = fullName.trim().split('/');
  return owner && repo ? { owner, repo } : null;
}

export function ProjectList({
  scope: initialScope = 'viewer',
  owner: initialOwner,
  repo: initialRepo,
  navigate,
}: {
  scope?: Scope | undefined;
  owner?: string | undefined;
  repo?: string | undefined;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [scope, setScope] = useState<Scope>(initialScope);
  const [owner, setOwner] = useState(initialOwner ?? '');
  const [repoFull, setRepoFull] = useState(
    initialOwner && initialRepo ? `${initialOwner}/${initialRepo}` : '',
  );
  const [query, setQuery] = useState('');
  // Debounced: one upstream GraphQL request per pause, not per keystroke.
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const [state, setState] = useState<'OPEN' | 'CLOSED' | 'ALL'>('ALL');
  const [title, setTitle] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const repoParts = splitFullName(repoFull);
  const ready =
    scope === 'viewer' || (scope === 'owner' ? Boolean(owner.trim()) : Boolean(repoParts));
  const projects = useQuery({
    ...trpc.integrations.githubProjects.queryOptions({
      scope,
      owner: scope === 'repo' ? repoParts?.owner : owner.trim() || undefined,
      repo: scope === 'repo' ? repoParts?.repo : undefined,
      query: debouncedQuery,
      state,
    }),
    enabled: ready,
    // Server degrades expected GitHub failures to data.error; retrying
    // (global default retry: 1) would just re-fire a doomed request.
    retry: false,
    staleTime: 60_000,
  });
  const create = useMutation(
    trpc.integrations.githubCreateProject.mutationOptions({
      onSuccess: (project) => {
        invalidate();
        setTitle('');
        setSubmitted(false);
        toast.add({ title: t('repository.projectsPage.createdToast', { title: project.title }) });
        navigate({
          kind: 'project',
          id: project.id,
          owner: project.ownerLogin,
          number: project.number,
        });
      },
      onError: githubErrorToast(t('repository.projectsPage.createFailed')),
    }),
  );

  const formErrors = submitted
    ? validateRequiredText(
        [
          {
            fieldId: 'github-project-title',
            label: t('repository.projectsPage.newTitlePlaceholder'),
            value: title,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const titleError = formErrors[0];
  const submitCreate = () => {
    setSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'github-project-title',
          label: t('repository.projectsPage.newTitlePlaceholder'),
          value: title,
        },
      ],
      t('formFieldRequired'),
    );
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    create.mutate({
      title: title.trim(),
      ownerLogin: scope === 'owner' && owner.trim() ? owner.trim() : undefined,
      repository: scope === 'repo' && repoParts ? repoParts : undefined,
    });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <KanbanSquare className="size-4 text-muted-foreground" />
        <span className="text-sm font-medium">{t('repository.projectsPage.title')}</span>
        <ToggleChips
          ariaLabel={t('repository.projectsPage.scopeAria')}
          value={scope}
          onChange={setScope}
          options={[
            ['viewer', t('repository.projectsPage.scopeMine')],
            ['owner', t('repository.projectsPage.scopeOwner')],
            ['repo', t('repository.projectsPage.scopeRepo')],
          ]}
        />
        {scope === 'owner' ? (
          <Input
            className="h-7 w-40 text-xs"
            placeholder={t('repository.projectsPage.ownerPlaceholder')}
            value={owner}
            onChange={(event) => setOwner(event.target.value)}
          />
        ) : null}
        {scope === 'repo' ? (
          <Input
            className="h-7 w-48 text-xs"
            placeholder={t('repository.projectsPage.repoPlaceholder')}
            value={repoFull}
            onChange={(event) => setRepoFull(event.target.value)}
          />
        ) : null}
        <span className="relative">
          <Search className="absolute top-1.5 start-1.5 size-3.5 text-muted-foreground" />
          <Input
            className="h-7 w-44 ps-6 text-xs"
            placeholder={t('repository.projectsPage.searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </span>
        <ToggleChips
          ariaLabel={t('repository.projectsPage.stateAria')}
          value={state}
          onChange={setState}
          options={[
            ['ALL', t('repository.projectsPage.stateAll')],
            ['OPEN', t('repository.projectsPage.stateOpen')],
            ['CLOSED', t('repository.projectsPage.stateClosed')],
          ]}
        />
      </div>
      <form
        className="flex flex-wrap items-end gap-2 border-b border-border px-3 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          submitCreate();
        }}
      >
        <FormErrorSummary errors={formErrors} />
        <span className="grid gap-1">
          <label htmlFor="github-project-title" className="text-xs text-muted-foreground">
            {t('repository.projectsPage.newTitlePlaceholder')}
            <RequiredMark />
          </label>
          <Input
            id="github-project-title"
            className="h-7 w-64 text-xs"
            placeholder={t('repository.projectsPage.newTitlePlaceholder')}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            aria-required="true"
            aria-invalid={!!titleError}
            aria-describedby={titleError ? 'github-project-title-error' : undefined}
          />
          {titleError ? (
            <span id="github-project-title-error" className="text-xs text-destructive">
              {titleError.message}
            </span>
          ) : null}
        </span>
        <Button size="sm" className="h-7" type="submit" disabled={create.isPending}>
          <Plus className="size-3.5" /> {t('repository.projectsPage.create')}
        </Button>
        <span className="text-caption text-muted-foreground">
          {scope === 'repo'
            ? t('repository.projectsPage.createHintRepo')
            : scope === 'owner'
              ? t('repository.projectsPage.createHintOwner')
              : t('repository.projectsPage.createHintMine')}
        </span>
      </form>
      <ScrollArea className="min-h-0 flex-1">
        <div className="grid gap-1 p-2">
          {!ready ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {scope === 'owner'
                ? t('repository.projectsPage.enterOwner')
                : t('repository.projectsPage.enterRepo')}
            </p>
          ) : projects.isPending ? (
            <>
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </>
          ) : projects.isError ? (
            <PanelError
              title={t('repository.projectsPage.couldNotLoadList')}
              error={projects.error}
              onRetry={() => void projects.refetch()}
            />
          ) : projects.data.error ? (
            <PanelError
              title={t('repository.projectsPage.couldNotLoadList')}
              error={new Error(projects.data.error.message)}
              onRetry={() => void projects.refetch()}
            />
          ) : projects.data.projects.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              {t('repository.projectsPage.noProjects')}
            </p>
          ) : (
            projects.data.projects.map((project) => (
              <Button
                variant="outline"
                size="default"
                key={project.id}
                type="button"
                className="min-w-0 rounded-md border border-border px-3 py-2 text-start hover:bg-accent"
                onClick={() =>
                  navigate({
                    kind: 'project',
                    id: project.id,
                    owner: project.ownerLogin,
                    number: project.number,
                  })
                }
              >
                <span className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="min-w-0 truncate text-sm font-medium">{project.title}</span>
                  <Badge variant="secondary" className="text-mini">
                    #{project.number}
                  </Badge>
                  {project.closed ? (
                    <Badge variant="outline">{t('repository.projectsPage.closedBadge')}</Badge>
                  ) : null}
                  {project.public ? (
                    <Badge variant="outline">{t('repository.projectsPage.publicBadge')}</Badge>
                  ) : null}
                  {project.template ? (
                    <Badge variant="outline">{t('repository.projectsPage.templateBadge')}</Badge>
                  ) : null}
                  <span className="ms-auto text-caption text-muted-foreground">
                    {t('repository.projectsPage.itemsUpdated', {
                      count: project.itemCount,
                      time: relativeTime(project.updatedAt),
                    })}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {project.ownerLogin}
                  {project.shortDescription ? ` — ${project.shortDescription}` : ''}
                </span>
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
