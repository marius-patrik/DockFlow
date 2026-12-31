import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, GitCommitHorizontal, Pencil, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cloneCommands, languageColor } from '../../functions/github-code';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { SocialPreviewSection } from './explore';
import { relativeTime, saveBase64Download, splitRepo, UserChip } from './shared';

export type Translate = ReturnType<typeof useTranslation>['t'];

async function copyText(text: string, label: string, t: Translate) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: t('repository.homePage.copied', { label }) });
  } catch {
    toast.add({ title: t('repository.homePage.copyFailed', { label: label.toLowerCase() }) });
  }
}

/** Repository-home sidebar: clone, archive, languages, people, community. */
export function RepoHomeSidebar({
  fullName,
  defaultBranch,
  description,
  homepage,
  topics,
  navigate,
}: {
  fullName: string;
  defaultBranch: string;
  description: string | null;
  homepage: string | null;
  topics: string[];
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [aboutOpen, setAboutOpen] = useState(false);
  const { owner, repo } = splitRepo(fullName);
  const home = useQuery(trpc.integrations.githubRepoHome.queryOptions({ owner, repo }));
  const githubAuth = useQuery(trpc.githubAuth.me.queryOptions());
  const archive = useMutation(
    trpc.integrations.githubRepoArchive.mutationOptions({
      onSuccess: (data) => saveBase64Download(data.filename, data.contentBase64),
      onError: (error) =>
        toast.add({ title: t('repository.homePage.archiveFailed'), description: error.message }),
    }),
  );
  const clone = cloneCommands(fullName, githubAuth.data?.hostname);
  const data = home.data;

  return (
    <aside className="grid w-64 shrink-0 content-start gap-4 border-s border-border px-3 py-3 max-lg:hidden">
      <section className="grid gap-1.5">
        <h3 className="flex items-center text-xs font-semibold">
          {t('repository.homePage.about')}
          <Button
            size="sm"
            variant="ghost"
            className="ms-auto h-6 w-6 p-0"
            aria-label={t('repository.homePage.editAbout')}
            onClick={() => setAboutOpen(true)}
          >
            <Pencil className="size-3.5" />
          </Button>
        </h3>
        {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        {homepage ? (
          <span className="truncate text-xs text-muted-foreground">{homepage}</span>
        ) : null}
        {topics.length ? (
          <span className="flex flex-wrap gap-1">
            {topics.map((topic) => (
              <Badge key={topic} variant="secondary" className="px-1.5 text-mini">
                {topic}
              </Badge>
            ))}
          </span>
        ) : null}
        {!description && !homepage && !topics.length ? (
          <p className="text-xs text-muted-foreground">{t('repository.homePage.noAbout')}</p>
        ) : null}
      </section>
      {aboutOpen ? (
        <AboutEditorDialog
          fullName={fullName}
          description={description ?? ''}
          homepage={homepage ?? ''}
          topics={topics}
          onClose={() => setAboutOpen(false)}
          onDone={() => {
            setAboutOpen(false);
            fireAndForget(
              'refresh GitHub queries after editing repository details',
              queryClient.invalidateQueries(trpc.integrations.pathFilter()),
            );
          }}
        />
      ) : null}

      <SocialPreviewSection fullName={fullName} />

      <section className="grid gap-1.5">
        <h3 className="text-xs font-semibold">{t('repository.homePage.clone')}</h3>
        {(
          [
            ['HTTPS', clone.https],
            ['SSH', clone.ssh],
            ['GitHub CLI', clone.cli],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
            <code className="min-w-0 flex-1 truncate rounded bg-muted/50 px-1.5 py-0.5 font-mono text-caption">
              {value}
            </code>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 w-6 shrink-0 p-0"
              aria-label={t('repository.homePage.copyClone', { label })}
              onClick={() => void copyText(value, label, t)}
            >
              <Copy className="size-3.5" />
            </Button>
          </div>
        ))}
        <div className="flex gap-1.5 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={archive.isPending}
            onClick={() => archive.mutate({ owner, repo, ref: defaultBranch, format: 'zip' })}
          >
            <Download className="size-3.5" /> ZIP
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={archive.isPending}
            onClick={() => archive.mutate({ owner, repo, ref: defaultBranch, format: 'tar' })}
          >
            <Download className="size-3.5" /> tar.gz
          </Button>
        </div>
      </section>

      {home.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : home.isError ? (
        <PanelError title={t('repository.homePage.detailsFailed')} error={home.error} />
      ) : data ? (
        <>
          {data.latestCommit ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">{t('repository.homePage.latestCommit')}</h3>
              <span className="flex min-w-0 items-center gap-1.5">
                <GitCommitHorizontal className="size-3.5 shrink-0 text-muted-foreground" />
                <code className="font-mono">{data.latestCommit.sha.slice(0, 7)}</code>
                <span className="min-w-0 truncate">{data.latestCommit.message}</span>
              </span>
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <UserChip user={data.latestCommit.author} />
                {data.latestCommit.authorName && !data.latestCommit.author
                  ? data.latestCommit.authorName
                  : null}
                · {relativeTime(data.latestCommit.date)}
                {data.latestCommit.verified ? (
                  <Badge variant="outline">{t('repository.homePage.verified')}</Badge>
                ) : null}
              </span>
            </section>
          ) : null}

          {data.languages.length ? (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-semibold">{t('repository.homePage.languages')}</h3>
              <div
                className="flex h-2 overflow-hidden rounded-full"
                role="img"
                aria-label={data.languages
                  .map((language) => `${language.name} ${language.percent}%`)
                  .join(', ')}
              >
                {data.languages.map((language) => (
                  <span
                    key={language.name}
                    style={{
                      width: `${language.percent}%`,
                      backgroundColor: languageColor(language.name),
                    }}
                  />
                ))}
              </div>
              <ul className="grid gap-0.5 text-xs">
                {data.languages.map((language) => (
                  <li key={language.name} className="flex items-center gap-1.5">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: languageColor(language.name) }}
                    />
                    <span className="min-w-0 truncate">{language.name}</span>
                    <span className="ms-auto text-muted-foreground">{language.percent}%</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.latestRelease ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">{t('repository.homePage.latestRelease')}</h3>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="text-start hover:underline"
                onClick={() => navigate({ kind: 'repo', repo: fullName, tab: 'releases' })}
              >
                {data.latestRelease.name || data.latestRelease.tagName}
                {data.latestRelease.prerelease ? ` ${t('repository.homePage.prerelease')}` : ''} ·{' '}
                {relativeTime(data.latestRelease.publishedAt)}
              </Button>
            </section>
          ) : null}

          {data.contributors.length ? (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-semibold">{t('repository.homePage.contributors')}</h3>
              <ul className="grid gap-1 text-xs">
                {data.contributors.slice(0, 10).map((contributor, index) => (
                  <li key={contributor.user?.login ?? index} className="flex items-center gap-1.5">
                    <UserChip user={contributor.user} />
                    <span className="ms-auto text-muted-foreground">
                      {contributor.contributions}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.environments.length ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">{t('repository.homePage.environments')}</h3>
              {data.environments.map((environment) => (
                <span key={environment.id} className="flex min-w-0 items-center gap-1.5">
                  <Badge variant="outline">{environment.name}</Badge>
                  {environment.protectionRules.length ? (
                    <span className="min-w-0 truncate text-muted-foreground">
                      {environment.protectionRules.join(', ')}
                    </span>
                  ) : null}
                </span>
              ))}
            </section>
          ) : null}

          {data.deployments.length ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">{t('repository.homePage.deployments')}</h3>
              {data.deployments.slice(0, 5).map((deployment) => (
                <span key={deployment.id} className="flex min-w-0 items-center gap-1.5">
                  <Badge variant="outline">{deployment.environment}</Badge>
                  <span className="min-w-0 truncate text-muted-foreground">
                    {deployment.ref} · {relativeTime(deployment.createdAt)}
                  </span>
                </span>
              ))}
            </section>
          ) : null}

          {data.community ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">
                {t('repository.homePage.community', { percent: data.community.healthPercentage })}
              </h3>
              {(
                [
                  [t('repository.homePage.communityDescription'), data.community.description],
                  ['README', data.community.files.readme],
                  [t('repository.homePage.licence'), data.community.files.license],
                  [t('repository.homePage.contributing'), data.community.files.contributing],
                  [t('repository.homePage.codeOfConduct'), data.community.files.codeOfConduct],
                  [t('repository.homePage.issueTemplate'), data.community.files.issueTemplate],
                  [t('repository.homePage.pullTemplate'), data.community.files.pullRequestTemplate],
                ] as const
              ).map(([label, present]) => (
                <span key={label} className="flex items-center gap-1.5">
                  {present ? (
                    <Check className="size-3.5 text-success" />
                  ) : (
                    <X className="size-3.5 text-muted-foreground" />
                  )}
                  <span className={present ? '' : 'text-muted-foreground'}>{label}</span>
                </span>
              ))}
            </section>
          ) : null}
        </>
      ) : null}
    </aside>
  );
}

function AboutEditorDialog({
  fullName,
  description: initialDescription,
  homepage: initialHomepage,
  topics: initialTopics,
  onClose,
  onDone,
}: {
  fullName: string;
  description: string;
  homepage: string;
  topics: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const [description, setDescription] = useState(initialDescription);
  const [homepage, setHomepage] = useState(initialHomepage);
  const [topics, setTopics] = useState(initialTopics.join(', '));
  const save = useMutation(
    trpc.integrations.githubUpdateRepoAbout.mutationOptions({
      onSuccess: () => {
        toast.add({ title: t('repository.homePage.aboutUpdated') });
        onDone();
      },
      onError: (error) =>
        toast.add({
          title: t('repository.homePage.aboutUpdateFailed'),
          description: error.message,
        }),
    }),
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('repository.homePage.editAbout')}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <label htmlFor="about-description" className="grid gap-1 text-xs font-medium">
            {t('repository.homePage.description')}
            <Input
              id="about-description"
              value={description}
              maxLength={350}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('repository.homePage.shortDescription')}
            />
          </label>
          <label htmlFor="about-homepage" className="grid gap-1 text-xs font-medium">
            {t('repository.homePage.website')}
            <Input
              id="about-homepage"
              value={homepage}
              maxLength={255}
              onChange={(event) => setHomepage(event.target.value)}
              placeholder="https://example.com"
            />
          </label>
          <label htmlFor="about-topics" className="grid gap-1 text-xs font-medium">
            {t('repository.homePage.topicsLabel')}
            <Input
              id="about-topics"
              value={topics}
              onChange={(event) => setTopics(event.target.value)}
              placeholder="react, typescript"
            />
          </label>
        </div>
        <DialogFooter>
          <Button size="sm" variant="ghost" onClick={onClose}>
            {t('repository.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                owner,
                repo,
                description,
                homepage,
                topics: topics
                  .split(',')
                  .map((topic) => topic.trim())
                  .filter(Boolean),
              })
            }
          >
            {t('repository.homePage.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Code search within the repository (GitHub search API, text matches). */
export function CodeSearchBox({
  fullName,
  navigate,
}: {
  fullName: string;
  navigate: (route: GitHubRoute) => void;
}) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const results = useQuery({
    ...trpc.integrations.githubCodeSearch.queryOptions({ query, owner, repo, perPage: 30 }),
    enabled: query.length > 0,
  });
  return (
    <div className="grid gap-1.5 px-3 pt-2">
      <form
        className="flex items-center gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(draft.trim());
        }}
      >
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t('repository.homePage.codeSearchPlaceholder')}
          aria-label={t('repository.homePage.codeSearchAria')}
          className="h-7 text-xs"
        />
        <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
          {t('repository.search')}
        </Button>
      </form>
      {query ? (
        results.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : results.isError ? (
          <PanelError title={t('repository.homePage.codeSearchFailed')} error={results.error} />
        ) : results.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('repository.homePage.noCodeMatches', { query })}
          </p>
        ) : (
          <div className="grid gap-0.5">
            <p className="text-caption text-muted-foreground">
              {t(
                results.data.total === 1
                  ? 'repository.homePage.results'
                  : 'repository.homePage.resultsPlural',
                {
                  count: results.data.total,
                },
              )}
              {results.data.incomplete ? ` ${t('repository.homePage.incomplete')}` : ''}
            </p>
            {results.data.items.map((item) => (
              <Button
                variant="ghost"
                size="default"
                key={`${item.repoFullName}:${item.path}:${item.sha}`}
                type="button"
                className="grid gap-0.5 rounded-md px-2 py-1.5 text-start hover:bg-accent"
                onClick={() =>
                  navigate({
                    kind: 'file',
                    repo: item.repoFullName,
                    path: item.path,
                    highlight: item.fragments[0] ?? query,
                  })
                }
              >
                <span className="truncate font-mono text-xs">{item.path}</span>
                {item.fragments.map((fragment) => (
                  <code
                    key={fragment}
                    className="line-clamp-2 whitespace-pre-wrap font-mono text-caption text-muted-foreground"
                  >
                    {fragment.trim()}
                  </code>
                ))}
              </Button>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
