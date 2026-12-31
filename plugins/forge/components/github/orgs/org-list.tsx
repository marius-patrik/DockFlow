import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Avatar, AvatarFallback, AvatarImage } from '@dockflow/lib/components/ui/avatar';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { ScrollArea } from '@dockflow/lib/components/ui/scroll-area';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { useTRPC } from '@dockflow/sdk/trpc';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { GitHubRoute } from '../../../functions/github-route';

export function OrgList({ navigate }: { navigate: (route: GitHubRoute) => void }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const orgs = useQuery(trpc.integrations.githubOrgs.queryOptions());
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <h2 className="px-3 pt-3 text-base font-semibold">{t('repository.orgsPage.title')}</h2>
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="grid gap-0.5 p-2">
          {orgs.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : orgs.isError ? (
            <PanelError
              title={t('repository.orgsPage.loadFailed')}
              error={orgs.error}
              onRetry={() => void orgs.refetch()}
            />
          ) : orgs.data.items.length === 0 ? (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t('repository.orgsPage.none')}
            </p>
          ) : (
            orgs.data.items.map((org) => (
              <Button
                variant="ghost"
                size="default"
                key={org.login}
                type="button"
                className="flex min-w-0 items-center gap-2.5 rounded-md px-2 py-2 text-start hover:bg-accent"
                onClick={() => navigate({ kind: 'org', org: org.login })}
              >
                <Avatar className="size-8 shrink-0 rounded-md">
                  <AvatarImage src={org.avatarUrl} alt="" />
                  <AvatarFallback className="rounded-md text-mini">
                    {org.login.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{org.login}</span>
                  {org.description ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {org.description}
                    </span>
                  ) : null}
                </span>
                {org.role ? <Badge variant="outline">{org.role}</Badge> : null}
              </Button>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
