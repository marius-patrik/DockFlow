import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { firstFormErrorFieldId } from '@dockflow/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@dockflow/lib/form-errors/validate-required-text';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';

type Doc = ImageOutputs['get'];
const labelCls = 'text-caption opacity-70';
const inputCls = 'rounded border bg-transparent px-1 py-0.5 text-xs';

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const humanise = (key: string) =>
  key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();

const mb = (bytes: number) =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
    : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

/** Slice 12 panel section: workspaces (built-in + custom, lock,
 * presentation/touch), panel visibility, menu customisation, shortcut
 * sets with conflict detection, the full preferences model (§23),
 * performance readout and the home-screen recent list. State is
 * per-account on the server (image.* auto-MCP); Dockflow profiles/theme
 * vars remain the outer customisation layer. */
export function WorkspaceSection({ doc, onDone }: { doc: Doc; onDone: () => void }) {
  const { t } = useTranslation();
  const trpc = getImageHost().useTrpc();
  const trpc = getImageHost().useImageApi();
  const state = useQuery(trpc.image.workspaceState.queryOptions());
  const perf = useQuery(trpc.image.performanceReadout.queryOptions({ id: doc.id }));
  const home = useQuery(trpc.image.homeScreen.queryOptions({}));
  const [customName, setCustomName] = useState('');
  const [customSubmitted, setCustomSubmitted] = useState(false);
  const [category, setCategory] = useState('general');
  const [log, setLog] = useState<string[]>([]);
  const refresh = {
    onSuccess: () => {
      state.refetch();
      perf.refetch();
      onDone();
    },
  };
  const setActive = useMutation(trpc.image.setActiveWorkspace.mutationOptions(refresh));
  const saveWorkspace = useMutation(trpc.image.saveWorkspace.mutationOptions(refresh));
  const deleteWorkspace = useMutation(trpc.image.deleteWorkspace.mutationOptions(refresh));
  const resetWorkspace = useMutation(trpc.image.resetWorkspace.mutationOptions(refresh));
  const togglePanel = useMutation(trpc.image.toggleWorkspacePanel.mutationOptions(refresh));
  const setFlags = useMutation(trpc.image.setWorkspaceFlags.mutationOptions(refresh));
  const savePrefs = useMutation(trpc.image.savePreferences.mutationOptions(refresh));
  const resetPrefs = useMutation(trpc.image.resetPreferences.mutationOptions(refresh));
  const exportKeys = useMutation(
    trpc.image.exportShortcutSet.mutationOptions({
      onSuccess: (r) => {
        download(r.name, r.kys);
        setLog([
          `Exported ${r.name}`,
          ...(r.conflicts.length
            ? r.conflicts.map((c) => `Conflict ${c.key}: ${c.commands.join(', ')}`)
            : ['No shortcut conflicts']),
        ]);
      },
    }),
  );

  const data = state.data;
  if (!data) return null;
  const { active } = data;
  const prefs = data.state.preferences;
  const categories = Object.keys(prefs);

  const customErrors = customSubmitted
    ? validateRequiredText(
        [
          {
            fieldId: 'image-workspace-custom-name',
            label: 'Custom workspace name',
            value: customName,
          },
        ],
        t('formFieldRequired'),
      )
    : [];
  const submitCustomWorkspace = () => {
    setCustomSubmitted(true);
    const errors = validateRequiredText(
      [
        {
          fieldId: 'image-workspace-custom-name',
          label: 'Custom workspace name',
          value: customName,
        },
      ],
      t('formFieldRequired'),
    );
    const first = firstFormErrorFieldId(errors);
    if (first) return focusFormField(first);
    saveWorkspace.mutate({ name: customName.trim(), panels: active.panels });
  };

  const setPref = (key: string, value: boolean | number | string) =>
    savePrefs.mutate({ preferences: { [category]: { ...prefs[category], [key]: value } } });

  return (
    <details>
      <summary className="cursor-pointer font-medium">Workspace &amp; preferences</summary>
      <div className="mt-1 flex flex-col gap-2">
        <div>
          <div className={labelCls}>Workspace</div>
          <div className="flex flex-wrap gap-1">
            {data.workspaces.map((w) => (
              <Button
                key={w.id}
                size="sm"
                variant={w.id === active.id ? 'default' : 'outline'}
                onClick={() => setActive.mutate({ workspaceId: w.id })}
              >
                {w.name}
              </Button>
            ))}
          </div>
          <div className="mt-1">
            <FormErrorSummary errors={customErrors} />
          </div>
          <div className="mt-1 flex flex-wrap items-end gap-1">
            <label className="grid gap-0.5" htmlFor="image-workspace-custom-name">
              <span className={labelCls}>
                Custom workspace name
                <RequiredMark />
              </span>
              <input
                id="image-workspace-custom-name"
                className={inputCls}
                placeholder="Custom workspace name"
                aria-required
                aria-invalid={customErrors[0] ? true : undefined}
                aria-describedby={customErrors[0] ? 'image-workspace-custom-name-error' : undefined}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitCustomWorkspace()}
              />
              {customErrors[0] ? (
                <span id="image-workspace-custom-name-error" className="text-xs text-destructive">
                  {customErrors[0].message}
                </span>
              ) : null}
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={saveWorkspace.isPending}
              onClick={submitCustomWorkspace}
            >
              Save current as custom
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => resetWorkspace.mutate({ workspaceId: active.id })}
            >
              Reset workspace
            </Button>
            {!active.builtin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => deleteWorkspace.mutate({ workspaceId: active.id })}
              >
                Delete workspace
              </Button>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-xs">
            {(
              [
                ['locked', 'Lock workspace'],
                ['presentationMode', 'Presentation mode'],
                ['touchWorkspace', 'Touch workspace'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={data.state[key]}
                  onChange={(e) => setFlags.mutate({ [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className={labelCls}>
            Panels in {active.name} ({active.panels.length}/{data.panels.length})
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
            {data.panels.map((p) => (
              <label key={p.id} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  disabled={data.state.locked}
                  checked={active.panels.includes(p.id)}
                  onChange={() => togglePanel.mutate({ workspaceId: active.id, panelId: p.id })}
                />
                {p.label}
              </label>
            ))}
          </div>
        </div>

        <div>
          <div className={labelCls}>
            Preferences ({data.preferenceDiffs.length} changed from defaults)
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <select
              aria-label="Preference category"
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {humanise(c)}
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={() => resetPrefs.mutate({ category })}>
              Reset category
            </Button>
            <Button size="sm" variant="outline" onClick={() => resetPrefs.mutate({})}>
              Reset all preferences
            </Button>
            <Button size="sm" variant="outline" onClick={() => exportKeys.mutate()}>
              Export shortcut set (.kys)
            </Button>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
            {Object.entries(prefs[category] ?? {}).map(([key, value]) =>
              typeof value === 'boolean' ? (
                <label key={key} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={(e) => setPref(key, e.target.checked)}
                  />
                  {humanise(key)}
                </label>
              ) : (
                <label key={key} className="flex items-center justify-between gap-1">
                  <span>{humanise(key)}</span>
                  <input
                    className={`${inputCls} w-24`}
                    type={typeof value === 'number' ? 'number' : 'text'}
                    defaultValue={value}
                    key={`${category}-${key}-${value}`}
                    onBlur={(e) =>
                      setPref(
                        key,
                        typeof value === 'number' ? Number(e.target.value) : e.target.value,
                      )
                    }
                  />
                </label>
              ),
            )}
          </div>
        </div>

        {perf.data && (
          <div className="text-xs opacity-80">
            Performance: efficiency {perf.data.efficiencyPercent}% · memory budget{' '}
            {mb(perf.data.memoryBudgetBytes)} of {mb(perf.data.totalMemoryBytes)} · document{' '}
            {mb(perf.data.documentBytes)} · history {mb(perf.data.historyBytes)} · scratch{' '}
            {mb(perf.data.scratchBytes)} on {perf.data.scratchDisk} · cache levels{' '}
            {perf.data.cachePyramid.length} · {perf.data.gpuStatus}
          </div>
        )}
        {data.shortcutConflicts.length > 0 && (
          <div className="text-xs text-destructive">
            Shortcut conflicts:{' '}
            {data.shortcutConflicts.map((c) => `${c.key} (${c.commands.join(', ')})`).join('; ')}
          </div>
        )}
        {home.data && home.data.recent.length > 0 && (
          <div className="text-xs opacity-80">
            Recent: {home.data.recent.map((d) => `${d.name} (${d.width}×${d.height})`).join(' · ')}
          </div>
        )}
        {log.map((line) => (
          <div key={line} className="text-xs opacity-80">
            {line}
          </div>
        ))}
      </div>
    </details>
  );
}
