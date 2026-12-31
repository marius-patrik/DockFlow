import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@dockflow/lib/components/ui/tabs';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Compass,
  Download,
  ExternalLink,
  GitFork,
  Import,
  Pin,
  Search,
  Star,
  Tag,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  inspectSocialPreviewCandidate,
  MARKETPLACE_CATEGORIES,
  parseImportSource,
  type SocialPreviewValidation,
  socialPreviewDownloadExtension,
  TRENDING_WINDOWS,
  type TrendingWindow,
  topicSearchQuery,
  validateSocialPreviewImage,
} from '../../functions/github-discovery';
import type { GitHubRoute } from '../../functions/github-route';
import { getForgeHost } from '../forge-host/get-forge-host';
import { selectClassName, splitRepo } from './shared';

export type Navigate = (route: GitHubRoute) => void;

export interface DiscoveryRepo {
  id: number;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  topics: string[];
}

function DiscoveryRepoRows({
  items,
  navigate,
  empty,
}: {
  items: DiscoveryRepo[];
  navigate: Navigate;
  empty: string;
}) {
  if (!items.length) return <p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-0.5 p-2">
      {items.map((repo) => (
        <Button
          variant="ghost"
          size="default"
          key={repo.id}
          type="button"
          onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
          className="rounded-md px-2 py-1.5 text-start hover:bg-accent"
        >
          <span className="block truncate text-sm font-medium">{repo.fullName}</span>
          {repo.description ? (
            <span className="block truncate text-xs text-muted-foreground">{repo.description}</span>
          ) : null}
          <span className="mt-0.5 flex flex-wrap items-center gap-3 text-caption text-muted-foreground">
            {repo.language ? <span>{repo.language}</span> : null}
            <span className="inline-flex items-center gap-0.5">
              <Star className="size-3" /> {repo.stars.toLocaleString(getAccountLocale().locale)}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <GitFork className="size-3" /> {repo.forks.toLocaleString(getAccountLocale().locale)}
            </span>
            {repo.topics.slice(0, 4).map((topic) => (
              <Badge key={topic} variant="secondary" className="px-1 text-mini">
                {topic}
              </Badge>
            ))}
          </span>
        </Button>
      ))}
    </div>
  );
}

/** Import an external git repository into GitHub (mirror clone + push). */
export function ImportRepoButton({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const source = parseImportSource(sourceUrl);
  const importRepo = useMutation(
    trpc.integrations.githubImportRepository.mutationOptions({
      onSuccess: (data) => {
        setOpen(false);
        setPassword('');
        fireAndForget(
          'refresh GitHub queries after importing a repository',
          queryClient.invalidateQueries(trpc.integrations.pathFilter()),
        );
        toast.add({
          title: t('repository.discovery.imported', { repo: data.fullName }),
          description: t('repository.discovery.refsMirrored', {
            count: data.refCount,
            source: data.sourceUrl,
          }),
        });
        navigate({ kind: 'repo', repo: data.fullName, tab: 'overview' });
      },
      onError: (error) =>
        toast.add({ title: t('repository.discovery.couldNotImport'), description: error.message }),
    }),
  );
  const formErrors = submitted
    ? collectFormErrors([
        {
          fieldId: 'github-import-source',
          label: t('repository.discovery.sourceUrlPlaceholder'),
          message: source
            ? null
            : sourceUrl.trim()
              ? t('repository.discovery.invalidSourceUrl')
              : t('formFieldRequired'),
        },
        {
          fieldId: 'github-import-name',
          label: t('repository.discovery.newRepositoryName'),
          message: name.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const sourceError = formErrors.find((e) => e.fieldId === 'github-import-source');
  const nameError = formErrors.find((e) => e.fieldId === 'github-import-name');
  const submitImport = () => {
    setSubmitted(true);
    const errors = collectFormErrors([
      {
        fieldId: 'github-import-source',
        label: t('repository.discovery.sourceUrlPlaceholder'),
        message: source
          ? null
          : sourceUrl.trim()
            ? t('repository.discovery.invalidSourceUrl')
            : t('formFieldRequired'),
      },
      {
        fieldId: 'github-import-name',
        label: t('repository.discovery.newRepositoryName'),
        message: name.trim() ? null : t('formFieldRequired'),
      },
    ]);
    const first = errors[0];
    if (first) {
      focusFormField(first.fieldId);
      return;
    }
    importRepo.mutate({
      sourceUrl: sourceUrl.trim(),
      name: name.trim(),
      org: org.trim() || undefined,
      private: isPrivate,
      description: '',
      sourceUsername: username.trim() || undefined,
      sourcePassword: password || undefined,
    });
  };
  const enterSubmit = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitImport();
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2"
        onClick={() => {
          setSubmitted(false);
          setOpen(true);
        }}
      >
        <Import className="size-3.5" /> {t('repository.discovery.import')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('repository.discovery.importRepository')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">
              {t('repository.discovery.importDescription')}
            </p>
            <FormErrorSummary errors={formErrors} />
            <span className="grid gap-1">
              <label htmlFor="github-import-source" className="text-xs text-muted-foreground">
                {t('repository.discovery.sourceUrlPlaceholder')}
                <RequiredMark />
              </label>
              <Input
                id="github-import-source"
                value={sourceUrl}
                onChange={(event) => {
                  setSourceUrl(event.target.value);
                  const parsed = parseImportSource(event.target.value);
                  if (parsed && !name) setName(parsed.suggestedName);
                }}
                onKeyDown={enterSubmit}
                placeholder={t('repository.discovery.sourceUrlPlaceholder')}
                aria-required="true"
                aria-invalid={!!sourceError}
                aria-describedby={sourceError ? 'github-import-source-error' : undefined}
              />
              {sourceError ? (
                <span id="github-import-source-error" className="text-xs text-destructive">
                  {sourceError.message}
                </span>
              ) : null}
            </span>
            <span className="grid gap-1">
              <label htmlFor="github-import-name" className="text-xs text-muted-foreground">
                {t('repository.discovery.newRepositoryName')}
                <RequiredMark />
              </label>
              <Input
                id="github-import-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={enterSubmit}
                placeholder={t('repository.discovery.newRepositoryName')}
                aria-required="true"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? 'github-import-name-error' : undefined}
              />
              {nameError ? (
                <span id="github-import-name-error" className="text-xs text-destructive">
                  {nameError.message}
                </span>
              ) : null}
            </span>
            <Input
              value={org}
              onChange={(event) => setOrg(event.target.value)}
              placeholder={t('repository.discovery.organizationOptional')}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder={t('repository.discovery.sourceUsername')}
                autoComplete="off"
              />
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={t('repository.discovery.sourcePassword')}
                autoComplete="off"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={isPrivate} onCheckedChange={(event) => setIsPrivate(event)} />
              {t('repository.discovery.privateRepository')}
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('repository.cancel')}
            </Button>
            <Button disabled={importRepo.isPending} onClick={submitImport}>
              {importRepo.isPending
                ? t('repository.discovery.importing')
                : t('repository.discovery.beginImport')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TrendingTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const [window, setWindow] = useState<TrendingWindow>('week');
  const [language, setLanguage] = useState('');
  const explore = useQuery(
    trpc.integrations.githubExplore.queryOptions({
      window,
      language: language.trim() || undefined,
      page: 1,
      perPage: 30,
    }),
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
        <ChoiceSelect
          aria-label={t('repository.discovery.trendingWindow')}
          className={selectClassName}
          value={window}
          onValueChange={(event) => setWindow(event as TrendingWindow)}
        >
          {TRENDING_WINDOWS.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          placeholder={t('repository.discovery.languageOptional')}
          className="h-7 w-44 text-xs"
        />
        <ImportRepoButton navigate={navigate} />
      </div>
      {explore.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : explore.isError ? (
        <PanelError title={t('repository.discovery.couldNotLoadExplore')} error={explore.error} />
      ) : (
        <>
          <p className="px-3 text-xs text-muted-foreground">{explore.data.note}</p>
          {explore.data.featuredTopics.length ? (
            <div className="flex flex-wrap gap-1 px-3">
              {explore.data.featuredTopics.map((topic) => (
                <Button
                  variant="ghost"
                  size="default"
                  key={topic.name}
                  type="button"
                  onClick={() =>
                    navigate({
                      kind: 'search',
                      query: topicSearchQuery(topic.name),
                      type: 'repositories',
                    })
                  }
                >
                  <Badge variant="secondary" className="px-1.5 text-mini">
                    <Tag className="size-3" /> {topic.displayName ?? topic.name}
                  </Badge>
                </Button>
              ))}
            </div>
          ) : null}
          <DiscoveryRepoRows
            items={explore.data.items}
            navigate={navigate}
            empty={t('repository.discovery.nothingTrending')}
          />
        </>
      )}
    </div>
  );
}

function TopicsTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const [query, setQuery] = useState('');
  const topics = useQuery(
    trpc.integrations.githubTopics.queryOptions({ query, page: 1, perPage: 30 }),
  );
  return (
    <div className="grid gap-2">
      <div className="relative px-3 pt-2">
        <Search className="pointer-events-none absolute top-1/2 start-5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('repository.discovery.searchTopics')}
          className="h-7 ps-7 text-xs"
        />
      </div>
      {topics.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : topics.isError ? (
        <PanelError title={t('repository.discovery.couldNotLoadTopics')} error={topics.error} />
      ) : topics.data.items.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-foreground">
          {t('repository.discovery.noTopicsMatch')}
        </p>
      ) : (
        <div className="grid gap-0.5 p-2">
          {topics.data.items.map((topic) => (
            <Button
              variant="ghost"
              size="default"
              key={topic.name}
              type="button"
              onClick={() =>
                navigate({
                  kind: 'search',
                  query: topicSearchQuery(topic.name),
                  type: 'repositories',
                })
              }
              className="rounded-md px-2 py-1.5 text-start hover:bg-accent"
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <Tag className="size-3.5 text-muted-foreground" />
                {topic.displayName ?? topic.name}
                {topic.featured ? (
                  <Badge variant="secondary" className="px-1 text-mini">
                    {t('repository.discovery.featured')}
                  </Badge>
                ) : null}
              </span>
              {topic.shortDescription ? (
                <span className="block truncate text-xs text-muted-foreground">
                  {topic.shortDescription}
                </span>
              ) : null}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function MarketplaceTab({ navigate }: { navigate: Navigate }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const [category, setCategory] = useState('actions');
  const [query, setQuery] = useState('');
  const marketplace = useQuery(
    trpc.integrations.githubMarketplace.queryOptions({
      category,
      query: query.trim() || undefined,
      page: 1,
      perPage: 30,
    }),
  );
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2">
        <ChoiceSelect
          aria-label={t('repository.discovery.marketplaceCategory')}
          className={selectClassName}
          value={category}
          onValueChange={(event) => setCategory(event)}
        >
          {MARKETPLACE_CATEGORIES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('repository.discovery.searchListings')}
          className="h-7 w-48 text-xs"
        />
      </div>
      {marketplace.isPending ? (
        <Skeleton className="m-3 h-24" />
      ) : marketplace.isError ? (
        <PanelError
          title={t('repository.discovery.couldNotLoadMarketplace')}
          error={marketplace.error}
        />
      ) : (
        <>
          <p className="px-3 text-xs text-muted-foreground">{marketplace.data.note}</p>
          <DiscoveryRepoRows
            items={marketplace.data.items}
            navigate={navigate}
            empty={t('repository.discovery.noListingsMatch')}
          />
        </>
      )}
    </div>
  );
}

/** Explore: trending, topics browse and Marketplace listings, in-app. */
export function ExploreView({
  section,
  navigate,
}: {
  section?: string | undefined;
  navigate: Navigate;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState(section ?? 'trending');
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="grid gap-2 py-2">
        <h2 className="flex items-center gap-1.5 px-3 text-sm font-semibold">
          <Compass className="size-4" /> {t('repository.exploreGitHub')}
        </h2>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="ms-3 w-fit">
            <TabsTrigger value="trending">{t('repository.discovery.trending')}</TabsTrigger>
            <TabsTrigger value="topics">{t('repository.discovery.topics')}</TabsTrigger>
            <TabsTrigger value="marketplace">{t('repository.discovery.marketplace')}</TabsTrigger>
          </TabsList>
          <TabsContent value="trending">
            <TrendingTab navigate={navigate} />
          </TabsContent>
          <TabsContent value="topics">
            <TopicsTab navigate={navigate} />
          </TabsContent>
          <TabsContent value="marketplace">
            <MarketplaceTab navigate={navigate} />
          </TabsContent>
        </Tabs>
      </div>
    </ScrollArea>
  );
}

/** Social-preview image for the repo-home sidebar (PLAN row 92). */
export function SocialPreviewSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const { owner, repo } = splitRepo(fullName);
  const preview = useQuery(trpc.integrations.githubSocialPreview.queryOptions({ owner, repo }));
  const [candidate, setCandidate] = useState<{
    name: string;
    validation: SocialPreviewValidation;
  } | null>(null);
  const checkFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Format + dimensions come from the file header itself, and a bitmap
    // decode must also succeed: a header-only/truncated file that cannot
    // decode stays dimension-less so validation refuses it.
    const inspected = inspectSocialPreviewCandidate(bytes);
    let { width, height } = inspected;
    try {
      const bitmap = await createImageBitmap(file);
      width ??= bitmap.width;
      height ??= bitmap.height;
      bitmap.close();
    } catch (error) {
      ignoreCaughtError(
        'read social preview image dimensions',
        error,
        'an undecodable image reads as unknown dimensions for validation',
      );
      width = undefined;
      height = undefined;
    }
    setCandidate({
      name: file.name,
      validation: validateSocialPreviewImage({ ...inspected, width, height }),
    });
  };
  return (
    <section className="grid gap-1.5">
      <h3 className="text-xs font-semibold">{t('repository.discovery.socialPreview')}</h3>
      {preview.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : preview.data?.image ? (
        <>
          <img
            src={`data:${preview.data.image.contentType};base64,${preview.data.image.dataBase64}`}
            alt={t('repository.discovery.socialPreviewAlt', { repo: fullName })}
            className="w-full rounded-md border border-border"
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-6 justify-start px-1 text-xs"
            onClick={() => {
              const link = document.createElement('a');
              link.href = `data:${preview.data?.image?.contentType};base64,${preview.data?.image?.dataBase64}`;
              link.download = `${repo}-social-preview.${socialPreviewDownloadExtension(
                preview.data?.image?.contentType ?? 'image/png',
              )}`;
              link.click();
            }}
          >
            <Download className="size-3.5" /> {t('repository.discovery.downloadPreview')}
          </Button>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">{t('repository.discovery.noPreviewImage')}</p>
      )}
      {preview.data ? (
        <>
          <p className="text-caption text-muted-foreground">
            {preview.data.usesCustomImage === true
              ? t('repository.discovery.customPreview')
              : preview.data.usesCustomImage === false
                ? t('repository.discovery.generatedPreview')
                : t('repository.discovery.customPreviewUnknown')}
          </p>
          <p className="text-caption text-muted-foreground">{preview.data.note}</p>
          <p className="text-caption text-muted-foreground">
            {t('repository.discovery.uploadPreviewHint')}
          </p>
          <label className="inline-flex h-6 cursor-pointer items-center gap-1 px-1 text-xs hover:bg-accent">
            <Upload className="size-3.5" /> {t('repository.discovery.uploadPreview')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void checkFile(file);
              }}
            />
          </label>
          {candidate ? (
            <div className="grid gap-0.5 text-caption">
              <p className={candidate.validation.ok ? 'text-muted-foreground' : 'text-destructive'}>
                {candidate.name}:{' '}
                {candidate.validation.ok
                  ? t('repository.discovery.previewFileValid')
                  : t('repository.discovery.previewFileInvalid')}
              </p>
              {candidate.validation.errors.map((error) => (
                <p key={error} className="text-destructive">
                  {error}
                </p>
              ))}
              {candidate.validation.warnings.map((warning) => (
                <p key={warning} className="text-muted-foreground">
                  {warning}
                </p>
              ))}
            </div>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 justify-start px-1 text-xs"
            onClick={() => window.open(preview.data?.settingsUrl, '_blank', 'noopener')}
          >
            <ExternalLink className="size-3.5" /> {t('repository.discovery.openGitHubSettings')}
          </Button>
        </>
      ) : null}
    </section>
  );
}

/** Pinned/pinnable items with the no-mutation state stated plainly. */
export function PinnedItemsNote({ login }: { login: string }) {
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
  const pinned = useQuery(trpc.integrations.githubPinnedItems.queryOptions({ login, org: false }));
  if (!pinned.data) return null;
  return (
    <p className="flex items-start gap-1.5 px-3 py-1 text-xs text-muted-foreground">
      <Pin className="mt-0.5 size-3.5 shrink-0" />
      <span>
        {t('repository.discovery.pinnedSummary', {
          pinned: pinned.data.pinned.length,
          remaining: pinned.data.remaining,
          pinnable: pinned.data.pinnable.length,
        })}{' '}
        {pinned.data.note}
      </span>
    </p>
  );
}
