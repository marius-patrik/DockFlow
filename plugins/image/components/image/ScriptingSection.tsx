import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const inputCls = 'rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const rowCls = 'flex flex-wrap items-center gap-1 text-xs';

/** Slice 22 panel section: scripting / plugin API surface (§37) — the
 * object-model catalogue scripts program against, verify-all probes
 * against a fixture document, and installed-plugin lifecycle
 * (enable/disable/remove with permission readout). Script editing and
 * running stay in Actions & automation. Everything via image.*
 * (auto-MCP). */
export function ScriptingSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const trpc = getImageHost().useTrpc();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('document');
  const [note, setNote] = useState('');
  const catalogue = useQuery(
    trpc.image.scriptApiCatalogue.queryOptions(query ? { query } : undefined),
  );
  const automation = useQuery(trpc.image.automationState.queryOptions({ id: doc.id }));
  const verifyQuery = useQuery({
    ...trpc.image.verifyScriptApi.queryOptions(),
    enabled: false,
  });
  const lifecycle = useMutation(
    trpc.image.pluginLifecycle.mutationOptions({
      onSuccess: (result) => {
        setNote(result.log.join('; '));
        fireAndForget('refresh image automation state', automation.refetch());
        onDone();
      },
      onError: (error) => setNote(error.message),
    }),
  );
  const areas = catalogue.data?.areas ?? [];
  const area = areas.find((entry) => entry.id === selected) ?? areas[0];
  const plugins = automation.data?.automation.plugins ?? [];

  return (
    <details>
      <summary className="cursor-pointer font-medium">Scripting &amp; plugin API</summary>
      <div className="mt-1 flex flex-col gap-1">
        {catalogue.data && (
          <div className="text-xs opacity-80">
            API {catalogue.data.summary.apiVersion} · {catalogue.data.summary.areas} areas ·{' '}
            {catalogue.data.summary.members} members ({catalogue.data.summary.available} available,{' '}
            {catalogue.data.summary.status} status) · permissions:{' '}
            {catalogue.data.summary.permissions.join(', ')}
          </div>
        )}
        <div className={rowCls}>
          <Input
            aria-label="Search scripting API"
            className={inputCls}
            placeholder="Search API…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ChoiceSelect
            aria-label="Scripting API area"
            className="bg-transparent text-xs"
            value={area?.id ?? ''}
            onValueChange={(e) => setSelected(e)}
          >
            {areas.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </ChoiceSelect>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void verifyQuery.refetch().then((r) => {
                if (r.data)
                  setNote(
                    `Verified ${r.data.passed}/${r.data.total} scripting API areas on a fixture document, ${r.data.failed} failed`,
                  );
              })
            }
          >
            Verify API
          </Button>
          {note && <span className="opacity-80">{note}</span>}
        </div>
        {area && (
          <div className="max-h-72 overflow-auto">
            <div className={rowCls}>
              <span className="font-medium">{area.object}</span>
            </div>
            {area.members.map((member) => (
              <div key={member.name} className={rowCls}>
                <span className="font-medium">{member.name}</span>
                <span className="opacity-60">{member.kind}</span>
                <span className="opacity-60">{member.detail}</span>
                {member.status === 'status' && <span className="opacity-60">status</span>}
                {member.procedure && <span className="opacity-60">{member.procedure}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="max-h-72 overflow-auto">
          {(verifyQuery.data?.results ?? []).map((result) => (
            <div key={result.id} className={rowCls}>
              <span className={result.pass ? 'text-success' : 'text-destructive'}>
                {result.pass ? '✓' : '✗'}
              </span>
              <span className="font-medium">{result.label}</span>
              <span className="opacity-60">{result.evidence}</span>
            </div>
          ))}
        </div>
        <div className="text-xs font-medium">Installed plugins ({plugins.length})</div>
        {plugins.length === 0 && (
          <div className="text-xs opacity-60">
            No plugins installed — register one from Actions &amp; automation.
          </div>
        )}
        {plugins.map((plugin) => (
          <div key={plugin.id} className={rowCls}>
            <span className="font-medium">
              {plugin.name} {plugin.version}
            </span>
            <span className="opacity-60">
              {plugin.kind} · API {plugin.apiVersion ?? '1.0.0'} ·{' '}
              {(plugin.permissions ?? []).join(', ') || 'no permissions'} ·{' '}
              {plugin.enabled === false ? 'disabled' : 'enabled'}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                lifecycle.mutate({
                  id: doc.id,
                  op: plugin.enabled === false ? 'enable' : 'disable',
                  pluginId: plugin.id,
                })
              }
            >
              {plugin.enabled === false ? 'Enable' : 'Disable'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => lifecycle.mutate({ id: doc.id, op: 'remove', pluginId: plugin.id })}
            >
              Remove
            </Button>
          </div>
        ))}
      </div>
    </details>
  );
}
