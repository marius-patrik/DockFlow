import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { PanelError } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useTRPC } from '@dockflow/lib/trpc';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { githubErrorToast } from './github-error-toast';
import { relativeTime } from './relative-time';
import { SecuritySectionScroll as SectionScroll } from './security-section-scroll';
import { SecurityUnavailable as Unavailable } from './security-unavailable';
import { SettingsSection } from './settings-section';
import { selectClassName } from './shared';
import { splitRepo } from './split-repo';
import { ToggleRow } from './toggle-row';
import { useInvalidateGitHub } from './use-invalidate-git-hub';

export function CodeqlSection({ fullName }: { fullName: string }) {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const { owner, repo } = splitRepo(fullName);
  const query = useQuery(trpc.integrations.githubCodeqlSetup.queryOptions({ owner, repo }));
  const [querySuite, setQuerySuite] = useState<'default' | 'extended'>('default');
  const [threatModel, setThreatModel] = useState<'remote' | 'remote_and_local'>('remote');
  useEffect(() => {
    if (query.data?.setup) {
      setQuerySuite(query.data.setup.querySuite === 'extended' ? 'extended' : 'default');
      setThreatModel(
        query.data.setup.threatModel === 'remote_and_local' ? 'remote_and_local' : 'remote',
      );
    }
  }, [query.data]);
  const update = useMutation(
    trpc.integrations.githubUpdateCodeqlSetup.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({
          title:
            variables.state === 'configured'
              ? t('repository.security.codeqlEnabled')
              : t('repository.security.codeqlDisabled'),
        });
        invalidate();
      },
      onError: githubErrorToast(t('repository.security.couldNotUpdateCodeql')),
    }),
  );

  return (
    <SectionScroll>
      <SettingsSection
        title={t('repository.security.codeqlSetup')}
        description={t('repository.security.codeqlDescription')}
      >
        {query.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : query.isError ? (
          <PanelError
            title={t('repository.security.couldNotLoadCodeql')}
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.unavailable || !query.data.setup ? (
          <Unavailable
            title={t('repository.security.codeqlNotAvailable')}
            detail={query.data.unavailable ?? t('repository.security.codeqlNeedsAdmin')}
          />
        ) : (
          <>
            <ToggleRow
              label={t('repository.security.defaultSetup')}
              description={
                query.data.setup.languages.length
                  ? `${t('repository.security.languagesList', {
                      languages: query.data.setup.languages.join(', '),
                    })}${query.data.setup.schedule ? ` · ${query.data.setup.schedule}` : ''}`
                  : t('repository.security.languagesDetected')
              }
              checked={query.data.setup.state === 'configured'}
              disabled={update.isPending}
              onChange={(enabled) =>
                update.mutate({
                  owner,
                  repo,
                  state: enabled ? 'configured' : 'not-configured',
                  querySuite,
                  threatModel,
                })
              }
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                {t('repository.security.querySuite')}
                <ChoiceSelect
                  aria-label={t('repository.security.querySuite')}
                  className={selectClassName}
                  value={querySuite}
                  onValueChange={(event) => setQuerySuite(event as 'default' | 'extended')}
                >
                  <option value="default">{t('repository.security.querySuiteDefault')}</option>
                  <option value="extended">{t('repository.security.querySuiteExtended')}</option>
                </ChoiceSelect>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                {t('repository.security.threatModel')}
                <ChoiceSelect
                  aria-label={t('repository.security.threatModel')}
                  className={selectClassName}
                  value={threatModel}
                  onValueChange={(event) => setThreatModel(event as 'remote' | 'remote_and_local')}
                >
                  <option value="remote">{t('repository.security.threatRemote')}</option>
                  <option value="remote_and_local">
                    {t('repository.security.threatRemoteLocal')}
                  </option>
                </ChoiceSelect>
              </label>
              <Button
                size="sm"
                variant="outline"
                disabled={update.isPending || query.data.setup.state !== 'configured'}
                onClick={() =>
                  update.mutate({ owner, repo, state: 'configured', querySuite, threatModel })
                }
              >
                {t('repository.security.applyOptions')}
              </Button>
            </div>
            {query.data.setup.updatedAt ? (
              <p className="text-xs text-muted-foreground">
                {t('repository.security.lastUpdated', {
                  time: relativeTime(query.data.setup.updatedAt),
                })}
              </p>
            ) : null}
          </>
        )}
      </SettingsSection>
    </SectionScroll>
  );
}
