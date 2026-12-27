import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, GitCommitHorizontal, Pencil, Search, X } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { cloneCommands, languageColor } from '@/lib/github-code';
import type { GitHubRoute } from '@/lib/github-route';
import { useTRPC } from '@/lib/trpc';
import { SocialPreviewSection } from './explore';
import { relativeTime, saveBase64Download, splitRepo, UserChip } from './shared';

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: `${label} copied` });
  } catch {
    toast.add({ title: `Could not copy ${label.toLowerCase()}` });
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
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [aboutOpen, setAboutOpen] = useState(false);
  const { owner, repo } = splitRepo(fullName);
  const home = useQuery(trpc.integrations.githubRepoHome.queryOptions({ owner, repo }));
  const archive = useMutation(
    trpc.integrations.githubRepoArchive.mutationOptions({
      onSuccess: (data) => saveBase64Download(data.filename, data.contentBase64),
      onError: (error) =>
        toast.add({ title: 'Could not download archive', description: error.message }),
    }),
  );
  const clone = cloneCommands(fullName);
  const data = home.data;

  return (
    <aside className="grid w-64 shrink-0 content-start gap-4 border-l border-border px-3 py-3 max-lg:hidden">
      <section className="grid gap-1.5">
        <h3 className="flex items-center text-xs font-semibold">
          About
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-6 w-6 p-0"
            aria-label="Edit About"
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
              <Badge key={topic} variant="secondary" className="px-1.5 text-[10px]">
                {topic}
              </Badge>
            ))}
          </span>
        ) : null}
        {!description && !homepage && !topics.length ? (
          <p className="text-xs text-muted-foreground">No description, website or topics yet.</p>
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
            void queryClient.invalidateQueries(trpc.integrations.pathFilter());
          }}
        />
      ) : null}

      <SocialPreviewSection fullName={fullName} />

      <section className="grid gap-1.5">
        <h3 className="text-xs font-semibold">Clone</h3>
        {(
          [
            ['HTTPS', clone.https],
            ['SSH', clone.ssh],
            ['GitHub CLI', clone.cli],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
            <code className="min-w-0 flex-1 truncate rounded bg-muted/50 px-1.5 py-0.5 font-mono text-[11px]">
              {value}
            </code>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 w-6 shrink-0 p-0"
              aria-label={`Copy ${label} clone command`}
              onClick={() => void copyText(value, label)}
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
        <PanelError title="Could not load repository details" error={home.error} />
      ) : data ? (
        <>
          {data.latestCommit ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">Latest commit</h3>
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
                {data.latestCommit.verified ? <Badge variant="outline">verified</Badge> : null}
              </span>
            </section>
          ) : null}

          {data.languages.length ? (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-semibold">Languages</h3>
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
                    <span className="ml-auto text-muted-foreground">{language.percent}%</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.latestRelease ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">Latest release</h3>
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => navigate({ kind: 'repo', repo: fullName, tab: 'releases' })}
              >
                {data.latestRelease.name || data.latestRelease.tagName}
                {data.latestRelease.prerelease ? ' (pre-release)' : ''} ·{' '}
                {relativeTime(data.latestRelease.publishedAt)}
              </button>
            </section>
          ) : null}

          {data.contributors.length ? (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-semibold">Contributors</h3>
              <ul className="grid gap-1 text-xs">
                {data.contributors.slice(0, 10).map((contributor, index) => (
                  <li key={contributor.user?.login ?? index} className="flex items-center gap-1.5">
                    <UserChip user={contributor.user} />
                    <span className="ml-auto text-muted-foreground">
                      {contributor.contributions}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.environments.length ? (
            <section className="grid gap-1 text-xs">
              <h3 className="text-xs font-semibold">Environments</h3>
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
              <h3 className="text-xs font-semibold">Deployments</h3>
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
                Community standards · {data.community.healthPercentage}%
              </h3>
              {(
                [
                  ['Description', data.community.description],
                  ['README', data.community.files.readme],
                  ['Licence', data.community.files.license],
                  ['Contributing guide', data.community.files.contributing],
                  ['Code of conduct', data.community.files.codeOfConduct],
                  ['Issue template', data.community.files.issueTemplate],
                  ['Pull request template', data.community.files.pullRequestTemplate],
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
  const trpc = useTRPC();
  const { owner, repo } = splitRepo(fullName);
  const [description, setDescription] = useState(initialDescription);
  const [homepage, setHomepage] = useState(initialHomepage);
  const [topics, setTopics] = useState(initialTopics.join(', '));
  const save = useMutation(
    trpc.integrations.githubUpdateRepoAbout.mutationOptions({
      onSuccess: () => {
        toast.add({ title: 'About updated' });
        onDone();
      },
      onError: (error) =>
        toast.add({ title: 'Could not update About', description: error.message }),
    }),
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit About</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          <label htmlFor="about-description" className="grid gap-1 text-xs font-medium">
            Description
            <Input
              id="about-description"
              value={description}
              maxLength={350}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Short description"
            />
          </label>
          <label htmlFor="about-homepage" className="grid gap-1 text-xs font-medium">
            Website
            <Input
              id="about-homepage"
              value={homepage}
              maxLength={255}
              onChange={(event) => setHomepage(event.target.value)}
              placeholder="https://example.com"
            />
          </label>
          <label htmlFor="about-topics" className="grid gap-1 text-xs font-medium">
            Topics (comma separated, up to 20)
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
            Cancel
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
            Save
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
  const trpc = useTRPC();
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
          placeholder="Search code in this repository…"
          aria-label="Search code in this repository"
          className="h-7 text-xs"
        />
        <Button size="sm" variant="outline" className="h-7 text-xs" type="submit">
          Search
        </Button>
      </form>
      {query ? (
        results.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : results.isError ? (
          <PanelError title="Code search failed" error={results.error} />
        ) : results.data.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">No code matches for “{query}”.</p>
        ) : (
          <div className="grid gap-0.5">
            <p className="text-[11px] text-muted-foreground">
              {results.data.total} result{results.data.total === 1 ? '' : 's'}
              {results.data.incomplete ? ' (incomplete)' : ''}
            </p>
            {results.data.items.map((item) => (
              <button
                key={`${item.repoFullName}:${item.path}:${item.sha}`}
                type="button"
                className="grid gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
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
                    className="line-clamp-2 whitespace-pre-wrap font-mono text-[11px] text-muted-foreground"
                  >
                    {fragment.trim()}
                  </code>
                ))}
              </button>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
