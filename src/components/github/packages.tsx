import { useMutation, useQuery } from '@tanstack/react-query';
import { Package, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PanelError } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { filterPackages, type GitHubPackageType, PACKAGE_TYPES } from '@/lib/github-insights';
import { useTRPC } from '@/lib/trpc';
import {
  githubErrorToast,
  relativeTime,
  selectClassName,
  splitRepo,
  useInvalidateGitHub,
} from './shared';

/**
 * Repository Packages tab (parity slice 13): GitHub packages are
 * owner-scoped, so the tab lists the owner's packages across types
 * with a this-repository filter, then versions per package with
 * delete/restore for packages and versions.
 */

interface SelectedPackage {
  name: string;
  packageType: GitHubPackageType;
}

export function PackagesTab({ fullName }: { fullName: string }) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const [repositoryOnly, setRepositoryOnly] = useState(true);
  const [packageType, setPackageType] = useState<'' | GitHubPackageType>('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SelectedPackage | null>(null);
  const [versionState, setVersionState] = useState<'active' | 'deleted'>('active');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const packages = useQuery(
    trpc.integrations.githubPackages.queryOptions({
      owner,
      repo,
      repositoryOnly,
      packageType: packageType || undefined,
    }),
  );
  const versions = useQuery({
    ...trpc.integrations.githubPackageVersions.queryOptions({
      owner,
      packageType: selected?.packageType ?? 'container',
      packageName: selected?.name ?? '',
      state: versionState,
    }),
    enabled: Boolean(selected),
  });

  const done = (title: string) => () => {
    toast.add({ title });
    setConfirmDelete(null);
    invalidate();
  };
  const deletePackage = useMutation(
    trpc.integrations.githubDeletePackage.mutationOptions({
      onSuccess: () => {
        setSelected(null);
        done('Package deleted')();
      },
      onError: githubErrorToast('Could not delete package'),
    }),
  );
  const deleteVersion = useMutation(
    trpc.integrations.githubDeletePackageVersion.mutationOptions({
      onSuccess: done('Package version deleted'),
      onError: githubErrorToast('Could not delete version'),
    }),
  );
  const restorePackage = useMutation(
    trpc.integrations.githubRestorePackage.mutationOptions({
      onSuccess: done('Package restored'),
      onError: githubErrorToast('Could not restore package'),
    }),
  );
  const restoreVersion = useMutation(
    trpc.integrations.githubRestorePackageVersion.mutationOptions({
      onSuccess: done('Package version restored'),
      onError: githubErrorToast('Could not restore version'),
    }),
  );

  if (packages.isPending) {
    return (
      <div className="grid gap-2 p-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (packages.isError)
    return <PanelError title="Could not load packages" error={packages.error} />;

  const items = filterPackages(packages.data.items, { query });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <select
          aria-label="Package scope"
          className={selectClassName}
          value={repositoryOnly ? 'repo' : 'owner'}
          onChange={(event) => setRepositoryOnly(event.target.value === 'repo')}
        >
          <option value="repo">This repository</option>
          <option value="owner">All {owner} packages</option>
        </select>
        <select
          aria-label="Package type"
          className={selectClassName}
          value={packageType}
          onChange={(event) => setPackageType(event.target.value as '' | GitHubPackageType)}
        >
          <option value="">All types</option>
          {PACKAGE_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search packages…"
          aria-label="Search packages"
          className="h-8 w-48"
        />
        <span className="text-xs text-muted-foreground">
          {packages.data.summary.total} packages · {packages.data.summary.publicCount} public ·{' '}
          {packages.data.summary.privateCount} private
          {repositoryOnly && packages.data.totalForOwner > packages.data.summary.total
            ? ` · ${packages.data.totalForOwner} for ${owner} in total`
            : ''}
        </span>
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-1 p-3">
          {items.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No packages{repositoryOnly ? ' published from this repository' : ''} yet. Packages
              appear here after a workflow or tool publishes one (container, npm, Maven, NuGet,
              RubyGems or Docker).
            </p>
          ) : (
            items.map((pkg) => {
              const isSelected =
                selected?.name === pkg.name && selected?.packageType === pkg.packageType;
              return (
                <div
                  key={`${pkg.packageType}:${pkg.name}`}
                  className="rounded-md border border-border"
                >
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left hover:bg-accent"
                    onClick={() =>
                      setSelected(
                        isSelected
                          ? null
                          : { name: pkg.name, packageType: pkg.packageType as GitHubPackageType },
                      )
                    }
                  >
                    <Package className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 truncate text-sm font-medium">{pkg.name}</span>
                    <Badge variant="secondary" className="shrink-0 px-1.5 text-[10px]">
                      {pkg.packageType}
                    </Badge>
                    <Badge variant="outline" className="shrink-0 px-1.5 text-[10px]">
                      {pkg.visibility}
                    </Badge>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                      {pkg.repository ?? owner} · updated {relativeTime(pkg.updatedAt)}
                    </span>
                  </button>
                  {isSelected && selected ? (
                    <div className="grid gap-2 border-t border-border px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Version state"
                          className={selectClassName}
                          value={versionState}
                          onChange={(event) =>
                            setVersionState(event.target.value as 'active' | 'deleted')
                          }
                        >
                          <option value="active">Active versions</option>
                          <option value="deleted">Deleted versions</option>
                        </select>
                        {versionState === 'deleted' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={restorePackage.isPending}
                            onClick={() =>
                              restorePackage.mutate({
                                owner,
                                packageType: selected.packageType,
                                packageName: selected.name,
                              })
                            }
                          >
                            Restore package
                          </Button>
                        ) : confirmDelete === selected.name ? (
                          <>
                            <span className="text-xs text-destructive">
                              Delete {selected.name} and all its versions?
                            </span>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={deletePackage.isPending}
                              onClick={() =>
                                deletePackage.mutate({
                                  owner,
                                  packageType: selected.packageType,
                                  packageName: selected.name,
                                })
                              }
                            >
                              Confirm delete
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmDelete(null)}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="ml-auto text-destructive"
                            onClick={() => setConfirmDelete(selected.name)}
                          >
                            <Trash2 className="size-3.5" /> Delete package
                          </Button>
                        )}
                      </div>
                      {versions.isPending ? (
                        <Skeleton className="h-10 w-full" />
                      ) : versions.isError ? (
                        <p className="text-xs text-destructive">{versions.error.message}</p>
                      ) : versions.data.items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No {versionState} versions.</p>
                      ) : (
                        versions.data.items.map((version) => (
                          <div key={version.id} className="flex min-w-0 items-center gap-2 text-sm">
                            <span className="min-w-0 truncate font-mono text-xs">
                              {version.name}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {relativeTime(version.updatedAt)}
                            </span>
                            {versionState === 'deleted' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="ml-auto h-6 text-xs"
                                disabled={restoreVersion.isPending}
                                onClick={() =>
                                  restoreVersion.mutate({
                                    owner,
                                    packageType: selected.packageType,
                                    packageName: selected.name,
                                    versionId: version.id,
                                  })
                                }
                              >
                                Restore
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="ml-auto h-6 text-xs text-destructive"
                                disabled={deleteVersion.isPending}
                                onClick={() =>
                                  deleteVersion.mutate({
                                    owner,
                                    packageType: selected.packageType,
                                    packageName: selected.name,
                                    versionId: version.id,
                                  })
                                }
                              >
                                <Trash2 className="size-3" /> Delete
                              </Button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
