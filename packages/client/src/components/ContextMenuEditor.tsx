import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Plus,
  RotateCcw,
  Upload,
  X,
} from '@/components/AnimatedIcon';
import { SurfaceIntro } from '@/components/SurfaceIntro';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { showUndoToast } from '@/components/undo-toast';
import i18n from '@/i18n';
import {
  CONTEXT_MENU_CATALOG,
  CONTEXT_MENU_SCOPES,
  type ContextMenuConfig,
  type ContextMenuCustomAction,
  type CustomActionKind,
} from '@/lib/context-menu-config';
import { PANEL_IDS, panelTitle } from '@/lib/layout';
import { listCommands } from '@/lib/list-commands';
import { parseContextMenuConfig } from '@/lib/parse-context-menu-config';
import { parseYaml } from '@/lib/parse-yaml';
import { stringifyYaml } from '@/lib/stringify-yaml';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';

/**
 * Context menu customization editor (Settings → Context menu).
 *
 * Edits `general.contextMenu` — the same JSON shipped in profile folders
 * as context-menu.yaml. Per target type: show/hide, rename, regroup
 * (group name = submenu, 'primary' = top-level) and reorder hook
 * actions; rename/reorder submenus; add custom actions (command, panel,
 * file, URL, shell). Import/export/reset included. Persists local +
 * Postgres via the settings record; applies live.
 */
export function ContextMenuEditor() {
  const rawConfig = useSetting<unknown>('general.contextMenu');
  const config = useMemo(() => parseContextMenuConfig(rawConfig), [rawConfig]);
  const [scope, setScope] = useState('file');
  const [jsonText, setJsonText] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<ContextMenuCustomAction>({
    id: '',
    label: '',
    kind: 'command',
    value: '',
    targets: ['file'],
    confirm: false,
  });

  const save = (next: ContextMenuConfig) => {
    const previous = config;
    updateSettingsValues({ 'general.contextMenu': next });
    showUndoToast(
      i18n.t('dataLoss.contextMenuEdited'),
      () => updateSettingsValues({ 'general.contextMenu': previous }),
      'context-menu-edit-undo',
    );
  };

  const target = config.targets[scope] ?? {};
  const setTarget = (patch: Partial<typeof target>) => {
    const nextTarget = { ...target, ...patch };
    const targets = { ...config.targets };
    if (Object.values(nextTarget).every((value) => value === undefined)) {
      delete targets[scope];
    } else {
      targets[scope] = nextTarget;
    }
    save({ ...config, targets });
  };

  // Rows: catalog for the scope + custom actions for the scope + any ids
  // already referenced by this scope's config (hook actions from panels).
  const rows = useMemo(() => {
    const byId = new Map<
      string,
      { id: string; label: string; group?: string | undefined; custom?: boolean }
    >();
    for (const entry of CONTEXT_MENU_CATALOG[scope] ?? []) byId.set(entry.id, entry);
    for (const action of config.customActions) {
      if (
        !action.targets ||
        action.targets.length === 0 ||
        action.targets.includes('*') ||
        action.targets.includes(scope)
      ) {
        byId.set(`custom:${action.id}`, {
          id: `custom:${action.id}`,
          label: action.label,
          custom: true,
        });
      }
    }
    const referenced = [
      ...(target.hidden ?? []),
      ...(target.order ?? []),
      ...Object.keys(target.labels ?? {}),
      ...Object.keys(target.groups ?? {}),
    ];
    for (const id of referenced) {
      if (!byId.has(id)) byId.set(id, { id, label: id });
    }
    const order = target.order ?? [];
    const rank = new Map(order.map((id, index) => [id, index]));
    return [...byId.values()].sort(
      (a, b) =>
        (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [config.customActions, scope, target]);

  const hidden = new Set(target.hidden ?? []);
  const moveRow = (id: string, delta: number) => {
    const ids = rows.map((row) => row.id);
    const index = ids.indexOf(id);
    const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= ids.length) return;
    const currentItem = ids[index];
    const nextItem = ids[nextIndex];
    if (currentItem === undefined || nextItem === undefined) return;
    ids[index] = nextItem;
    ids[nextIndex] = currentItem;
    setTarget({ order: ids });
  };

  const addCustomAction = () => {
    const id =
      draft.id.trim() ||
      draft.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    if (!id || !draft.label.trim() || !draft.value.trim()) {
      toast.add({ title: 'Label and value are required' });
      return;
    }
    if (config.customActions.some((action) => action.id === id)) {
      toast.add({ title: `Custom action “${id}” already exists` });
      return;
    }
    save({
      ...config,
      customActions: [
        ...config.customActions,
        { ...draft, id, label: draft.label.trim(), value: draft.value.trim() },
      ],
    });
    setDraft({ ...draft, id: '', label: '', value: '' });
    toast.add({ title: `Custom action ${id} added` });
  };

  const exportConfig = () => {
    const doc = {
      kind: 'context-menu',
      label: 'Context menu',
      settings: { 'general.contextMenu': config },
    };
    const url = URL.createObjectURL(new Blob([stringifyYaml(doc)], { type: 'application/yaml' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'context-menu.yaml';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importConfig = (text: string) => {
    try {
      const parsed = parseYaml<Record<string, unknown>>(text);
      // Accept a profile layer doc or the bare config.
      const settings = parsed.settings as Record<string, unknown> | undefined;
      const next = parseContextMenuConfig(settings?.['general.contextMenu'] ?? parsed);
      save(next);
      toast.add({ title: 'Context menu imported' });
    } catch {
      toast.add({ title: 'Import failed', description: 'Not valid YAML.' });
    }
  };

  const commands = listCommands();

  return (
    <div className="box-border w-full min-w-0 max-w-5xl space-y-8 px-6 pt-5 pb-10">
      <SurfaceIntro id="context-menu" />
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Context menu</h3>
          <p className="text-sm text-muted-foreground">
            Right-click menus are fully customizable per target type: show/hide, rename, reorder,
            and regroup actions (group name = submenu, <code>primary</code> = top-level). This is
            the <code>context-menu.yaml</code> profile layer; it stacks with themes and syncs to
            your account. Hook actions not listed here can still be customized by id via YAML import
            below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={scope} onValueChange={(value) => value && setScope(value)}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTEXT_MENU_SCOPES.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const targets = { ...config.targets };
              delete targets[scope];
              save({ ...config, targets });
            }}
          >
            <RotateCcw className="size-3.5" /> Reset this target
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => save({ version: 1, targets: {}, customActions: [] })}
          >
            <RotateCcw className="size-3.5" /> Reset all
          </Button>
          <Button size="sm" variant="outline" onClick={exportConfig}>
            <Download className="size-3.5" /> Export context-menu.yaml
          </Button>
          <Button size="sm" variant="outline" onClick={() => importInput.current?.click()}>
            <Upload className="size-3.5" /> Import
          </Button>
          <input
            ref={importInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void file.text().then(importConfig);
            }}
          />
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No catalog actions for this target — its hook actions appear here once referenced in the
            JSON, and custom actions below can target it.
          </p>
        ) : (
          <div className="grid gap-1">
            <div className="flex items-center gap-2 px-2 text-caption text-muted-foreground">
              <span className="w-10">Show</span>
              <span className="min-w-0 flex-1">Action (id)</span>
              <span className="w-44">Rename</span>
              <span className="w-36">Group / submenu</span>
              <span className="w-16">Order</span>
            </div>
            {rows.map((row, index) => (
              <div
                key={row.id}
                className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
              >
                <span className="w-10">
                  <Switch
                    checked={!hidden.has(row.id)}
                    onCheckedChange={(shown) =>
                      setTarget({
                        hidden: shown
                          ? (target.hidden ?? []).filter((id) => id !== row.id)
                          : [...(target.hidden ?? []), row.id],
                      })
                    }
                  />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">
                  {row.label}{' '}
                  <span className="font-mono text-caption text-muted-foreground">{row.id}</span>
                </span>
                <Input
                  className="w-44"
                  placeholder={row.label}
                  value={target.labels?.[row.id] ?? ''}
                  onChange={(event) =>
                    setTarget({
                      labels: { ...target.labels, [row.id]: event.target.value },
                    })
                  }
                />
                <Input
                  className="w-36"
                  placeholder={row.group ?? 'primary / Panel / …'}
                  value={target.groups?.[row.id] ?? ''}
                  onChange={(event) =>
                    setTarget({
                      groups: { ...target.groups, [row.id]: event.target.value },
                    })
                  }
                />
                <span className="flex w-16 gap-1">
                  <Tip content="Move up">
                    <Button
                      size="icon"
                      aria-label="Move up"
                      variant="ghost"
                      className="size-7"
                      disabled={index === 0}
                      onClick={() => moveRow(row.id, -1)}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip content="Move down">
                    <Button
                      size="icon"
                      aria-label="Move down"
                      variant="ghost"
                      className="size-7"
                      disabled={index === rows.length - 1}
                      onClick={() => moveRow(row.id, 1)}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                  </Tip>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1 text-sm">
            <span className="text-muted-foreground">Submenu order (comma-separated)</span>
            <Input
              placeholder="Clipboard, Panel, Window, Layout, View, App"
              value={(target.groupOrder ?? []).join(', ')}
              onChange={(event) =>
                setTarget({
                  groupOrder: event.target.value
                    .split(',')
                    .map((entry) => entry.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="space-y-1 text-sm">
            <span className="text-muted-foreground">Submenu renames (Group=Label, …)</span>
            <Input
              placeholder="Panel=Tools, Window=Panel window"
              value={Object.entries(target.groupLabels ?? {})
                .map(([group, label]) => `${group}=${label}`)
                .join(', ')}
              onChange={(event) =>
                setTarget({
                  groupLabels: Object.fromEntries(
                    event.target.value
                      .split(',')
                      .map((entry) => entry.split('=').map((part) => part.trim()))
                      .filter(([group, label]) => group && label),
                  ),
                })
              }
            />
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Custom actions</h3>
          <p className="text-sm text-muted-foreground">
            Run a command, open a panel/file/URL, or run a shell command in the terminal. Values may
            use <code>{'{path}'}</code> <code>{'{name}'}</code> <code>{'{label}'}</code>{' '}
            <code>{'{href}'}</code> <code>{'{src}'}</code> from the clicked target.
          </p>
        </div>
        <div className="grid gap-1">
          {config.customActions.map((action) => (
            <div
              key={action.id}
              className="flex flex-wrap items-center gap-2 rounded-md border border-border px-2 py-1.5 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">
                {action.label}{' '}
                <span className="font-mono text-caption text-muted-foreground">
                  custom:{action.id} · {action.kind} · {action.value} ·{' '}
                  {(action.targets ?? ['*']).join(', ')}
                  {action.group ? ` · ${action.group}` : ''}
                  {action.confirm ? ' · confirm' : ''}
                </span>
              </span>
              <Tip content="Delete custom action" consequence="Removes it from every context menu.">
                <Button
                  size="icon"
                  aria-label="Delete custom action"
                  variant="ghost"
                  className="size-7"
                  onClick={() =>
                    save({
                      ...config,
                      customActions: config.customActions.filter((entry) => entry.id !== action.id),
                    })
                  }
                >
                  <X className="size-3.5" />
                </Button>
              </Tip>
            </div>
          ))}
          {config.customActions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No custom actions yet.</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="w-44"
            placeholder="Label"
            value={draft.label}
            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
          />
          <Select
            value={draft.kind}
            onValueChange={(value) =>
              value && setDraft({ ...draft, kind: value as CustomActionKind })
            }
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="command">Command</SelectItem>
              <SelectItem value="panel">Open panel</SelectItem>
              <SelectItem value="file">Open file</SelectItem>
              <SelectItem value="url">Open URL</SelectItem>
              <SelectItem value="shell">Shell command</SelectItem>
            </SelectContent>
          </Select>
          {draft.kind === 'command' ? (
            <Select
              value={draft.value}
              onValueChange={(value) => value && setDraft({ ...draft, value })}
            >
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Command…" />
              </SelectTrigger>
              <SelectContent>
                {commands.map((command) => (
                  <SelectItem key={command.id} value={command.id}>
                    {command.label} ({command.id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : draft.kind === 'panel' ? (
            <Select
              value={draft.value}
              onValueChange={(value) => value && setDraft({ ...draft, value })}
            >
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Panel…" />
              </SelectTrigger>
              <SelectContent>
                {PANEL_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {panelTitle(id)} ({id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              className="w-72"
              placeholder={
                draft.kind === 'shell'
                  ? 'git status'
                  : draft.kind === 'url'
                    ? 'https://example.com/{name}'
                    : 'docs/{name}'
              }
              value={draft.value}
              onChange={(event) => setDraft({ ...draft, value: event.target.value })}
            />
          )}
          <Input
            className="w-44"
            placeholder="Targets (file, folder / *)"
            value={(draft.targets ?? []).join(', ')}
            onChange={(event) =>
              setDraft({
                ...draft,
                targets: event.target.value
                  .split(',')
                  .map((entry) => entry.trim())
                  .filter(Boolean),
              })
            }
          />
          <Input
            className="w-36"
            placeholder="Group (optional)"
            value={draft.group ?? ''}
            onChange={(event) => setDraft({ ...draft, group: event.target.value || undefined })}
          />
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Switch
              checked={draft.confirm === true}
              onCheckedChange={(confirm) => setDraft({ ...draft, confirm })}
            />
            Confirm first
          </span>
          <Button size="sm" onClick={addCustomAction}>
            <Plus className="size-3.5" /> Add action
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">JSON</h3>
          <p className="text-sm text-muted-foreground">
            The full config (bare or profile-layer shape). Apply replaces the current config.
          </p>
        </div>
        <Textarea
          aria-label="Context menu config JSON"
          className="min-h-48 font-mono text-xs"
          value={jsonText ?? JSON.stringify(config, null, 2)}
          onChange={(event) => setJsonText(event.target.value)}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={jsonText === null}
            onClick={() => {
              if (jsonText !== null) importConfig(jsonText);
              setJsonText(null);
            }}
          >
            Apply JSON
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setJsonText(null)}>
            Discard edits
          </Button>
        </div>
      </section>
    </div>
  );
}
