import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { filterPackages } from '@dockflow/plugin-forge/functions/filter-packages';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Package, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type GitHubPackageType, PACKAGE_TYPES } from '../../functions/github-insights';
import { getForgeHost } from '../forge-host/get-forge-host';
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
  const { t } = useTranslation();
  const trpc = getForgeHost().useForgeApi();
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
        done(t('repository.packages.packageDeleted'))();
      },
      onError: githubErrorToast(t('repository.packages.couldNotDeletePackage')),
    }),
  );
  const deleteVersion = useMutation(
    trpc.integrations.githubDeletePackageVersion.mutationOptions({
      onSuccess: done(t('repository.packages.versionDeleted')),
      onError: githubErrorToast(t('repository.packages.couldNotDeleteVersion')),
    }),
  );
  const restorePackage = useMutation(
    trpc.integrations.githubRestorePackage.mutationOptions({
      onSuccess: done(t('repository.packages.packageRestored')),
      onError: githubErrorToast(t('repository.packages.couldNotRestorePackage')),
    }),
  );
  const restoreVersion = useMutation(
    trpc.integrations.githubRestorePackageVersion.mutationOptions({
      onSuccess: done(t('repository.packages.versionRestored')),
      onError: githubErrorToast(t('repository.packages.couldNotRestoreVersion')),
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
    return <PanelError title={t('repository.packages.couldNotLoad')} error={packages.error} />;

  const items = filterPackages(packages.data.items, { query });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
        <ChoiceSelect
          aria-label={t('repository.packages.scope')}
          className={selectClassName}
          value={repositoryOnly ? 'repo' : 'owner'}
          onValueChange={(event) => setRepositoryOnly(event === 'repo')}
        >
          <option value="repo">{t('repository.packages.thisRepository')}</option>
          <option value="owner">{t('repository.packages.allOwnerPackages', { owner })}</option>
        </ChoiceSelect>
        <ChoiceSelect
          aria-label={t('repository.packages.type')}
          className={selectClassName}
          value={packageType}
          onValueChange={(event) => setPackageType(event as '' | GitHubPackageType)}
        >
          <option value="">{t('repository.packages.allTypes')}</option>
          {PACKAGE_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </ChoiceSelect>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('repository.packages.searchPlaceholder')}
          aria-label={t('repository.packages.search')}
          className="h-8 w-48"
        />
        <span className="text-xs text-muted-foreground">
          {t('repository.packages.summary', {
            total: packages.data.summary.total,
            publicCount: packages.data.summary.publicCount,
            privateCount: packages.data.summary.privateCount,
          })}
          {repositoryOnly && packages.data.totalForOwner > packages.data.summary.total
            ? ` ${t('repository.packages.ownerTotal', {
                total: packages.data.totalForOwner,
                owner,
              })}`
            : ''}
        </span>
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-1 p-3">
          {items.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              {repositoryOnly
                ? t('repository.packages.noPackagesRepo')
                : t('repository.packages.noPackages')}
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
                  <Button
                    variant="row"
                    size="sm"
                    type="button"
                    className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-start hover:bg-accent"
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
                    <Badge variant="secondary" className="shrink-0 px-1.5 text-mini">
                      {pkg.packageType}
                    </Badge>
                    <Badge variant="outline" className="shrink-0 px-1.5 text-mini">
                      {pkg.visibility === 'public'
                        ? t('repository.packages.visibilityPublic')
                        : pkg.visibility === 'private'
                          ? t('repository.packages.visibilityPrivate')
                          : pkg.visibility}
                    </Badge>
                    <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                      {t('repository.packages.updatedFrom', {
                        repo: pkg.repository ?? owner,
                        time: relativeTime(pkg.updatedAt),
                      })}
                    </span>
                  </Button>
                  {isSelected && selected ? (
                    <div className="grid gap-2 border-t border-border px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <ChoiceSelect
                          aria-label={t('repository.packages.versionState')}
                          className={selectClassName}
                          value={versionState}
                          onValueChange={(event) => setVersionState(event as 'active' | 'deleted')}
                        >
                          <option value="active">{t('repository.packages.activeVersions')}</option>
                          <option value="deleted">
                            {t('repository.packages.deletedVersions')}
                          </option>
                        </ChoiceSelect>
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
                            {t('repository.packages.restorePackage')}
                          </Button>
                        ) : confirmDelete === selected.name ? (
                          <>
                            <span className="text-xs text-destructive">
                              {t('repository.packages.deleteConfirm', { name: selected.name })}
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
                              {t('repository.packages.confirmDelete')}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmDelete(null)}
                            >
                              {t('repository.cancel')}
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="ms-auto text-destructive"
                            onClick={() => setConfirmDelete(selected.name)}
                          >
                            <Trash2 className="size-3.5" /> {t('repository.packages.deletePackage')}
                          </Button>
                        )}
                      </div>
                      {versions.isPending ? (
                        <Skeleton className="h-10 w-full" />
                      ) : versions.isError ? (
                        <p className="text-xs text-destructive">{versions.error.message}</p>
                      ) : versions.data.items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t('repository.packages.noVersions', {
                            state: t(
                              versionState === 'active'
                                ? 'repository.packages.active'
                                : 'repository.packages.deleted',
                            ),
                          })}
                        </p>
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
                                className="ms-auto h-6 text-xs"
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
                                {t('repository.packages.restore')}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                className="ms-auto h-6 text-xs text-destructive"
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
                                <Trash2 className="size-3" /> {t('repository.deletePackageVersion')}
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
