import { PanelError, PanelLoading } from '@dockflow/lib/components/PanelStates';
import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreferencesHost } from './preferences-host/get-preferences-host';

/**
 * Settings → Language Servers (.agents/requirements/lsp.md slice 5): registry
 * browser over `lsp.servers` — detected source/version, live state,
 * diagnostics totals, stderr tail, explicit managed install,
 * restart/stop. Same host-access-gated procedures agents use via MCP;
 * installs never happen silently (button = explicit consent).
 */
export function LanguageServersSettings() {
  const { t } = useTranslation();
  const trpc = getPreferencesHost().usePreferencesApi();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const servers = useQuery({
    ...trpc.lsp.servers.queryOptions(),
    refetchInterval: 5000,
  });

  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: trpc.lsp.servers.queryKey() });
  const install = useMutation(
    trpc.lsp.install.mutationOptions({
      onSuccess: (result) => {
        toast.add({
          title: t('lsp.installed', { defaultValue: 'Language server installed' }),
          description: result.hint ?? result.source ?? undefined,
        });
        invalidate();
      },
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const restart = useMutation(
    trpc.lsp.restart.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const stop = useMutation(
    trpc.lsp.stop.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.add({ title: error.message }),
    }),
  );
  const busy = install.isPending || restart.isPending || stop.isPending;

  if (servers.isPending) {
    return <PanelLoading label={t('lsp.loading', { defaultValue: 'Loading language servers…' })} />;
  }
  if (servers.isError) {
    return (
      <PanelError
        title={t('lsp.loadFailed', { defaultValue: 'Could not load language servers' })}
        error={servers.error}
        onRetry={() => void servers.refetch()}
      />
    );
  }

  const query = search.trim().toLowerCase();
  const visible = servers.data.servers.filter(
    (server) =>
      !query ||
      server.label.toLowerCase().includes(query) ||
      server.id.includes(query) ||
      server.languages.some((language) => language.includes(query)),
  );
  const workspaceRoot = servers.data.servers[0]?.workspaceRoot;

  return (
    <div className="box-border w-full min-w-0 max-w-3xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h2 className="text-base font-medium">
          {t('lsp.title', { defaultValue: 'Language servers' })}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('lsp.description', {
            defaultValue:
              'One server-side LSP host per workspace, shared by the editor and agents. Servers start lazily on the first matching file; installs are explicit and pinned.',
          })}
        </p>
        {workspaceRoot ? (
          <p className="mt-1 truncate text-xs text-muted-foreground">{workspaceRoot}</p>
        ) : null}
      </div>
      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('lsp.search', { defaultValue: 'Search servers or languages…' })}
        aria-label={t('lsp.search', { defaultValue: 'Search servers or languages…' })}
      />
      {visible.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">
          {t('lsp.noMatches', { defaultValue: 'No language servers match.' })}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {visible.map((server) => (
            <li key={server.id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{server.label}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {server.languages.join(', ')}
                    {server.source ? ` · ${server.source}` : ''}
                    {server.version ? ` · ${server.version}` : ''}
                  </p>
                </div>
                <Badge
                  variant={
                    server.state === 'running'
                      ? 'default'
                      : server.state === 'failed'
                        ? 'destructive'
                        : 'secondary'
                  }
                >
                  {t(`lsp.state.${server.state}`, { defaultValue: server.state })}
                </Badge>
                {server.state === 'unavailable' && server.installable ? (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => install.mutate({ serverId: server.id })}
                  >
                    {t('lsp.install', { defaultValue: 'Install' })}
                  </Button>
                ) : null}
                {server.state !== 'unavailable' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => restart.mutate({ serverId: server.id })}
                  >
                    {t('lsp.restart', { defaultValue: 'Restart' })}
                  </Button>
                ) : null}
                {server.state === 'running' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => stop.mutate({ serverId: server.id })}
                  >
                    {t('lsp.stop', { defaultValue: 'Stop' })}
                  </Button>
                ) : null}
                {server.stderrTail.length > 0 || server.lastError ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={expanded === server.id}
                    onClick={() => setExpanded(expanded === server.id ? null : server.id)}
                  >
                    {t('lsp.logs', { defaultValue: 'Logs' })}
                  </Button>
                ) : null}
              </div>
              {server.state === 'running' || server.diagnostics.files > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t('lsp.stats', {
                    defaultValue:
                      '{{documents}} open documents · {{errors}} errors · {{warnings}} warnings in {{files}} files',
                    documents: server.openDocuments,
                    errors: server.diagnostics.errors,
                    warnings: server.diagnostics.warnings,
                    files: server.diagnostics.files,
                  })}
                </p>
              ) : null}
              {server.state === 'unavailable' && server.installHint ? (
                <p className="text-xs text-muted-foreground">{server.installHint}</p>
              ) : null}
              {expanded === server.id ? (
                <pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">
                  {[server.lastError, ...server.stderrTail].filter(Boolean).join('\n')}
                </pre>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
