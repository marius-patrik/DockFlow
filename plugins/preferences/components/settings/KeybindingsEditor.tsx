import { writeClipboardText } from '@dockflow/lib/clipboard/write-clipboard-text';
import { Copy, RotateCcw, X } from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import {
  advanceChordCapture,
  type ChordCaptureState,
} from '@dockflow/lib/keybinding-conflict/advance-chord-capture';
import { findDuplicateBindings } from '@dockflow/lib/keybinding-conflict/find-duplicate-bindings';
import {
  type BindingConflictResolution,
  resolveBindingConflict,
} from '@dockflow/lib/keybinding-conflict/resolve-binding-conflict';
import { parseWhenClause } from '@dockflow/lib/keybinding-when/parse-when-clause';
import {
  bindingFor,
  bindingFromEvent,
  conflictsFor,
  formatBinding,
  getBindingOverrides,
  getWhenClauseOverrides,
  isOverridden,
  listCommands,
  setKeybindingCapture,
  useKeybindingsVersion,
  whenClauseFor,
} from '@dockflow/lib/keybindings';
import { getSettingsValues, updateSettingsValues } from '@dockflow/lib/settings';
import {
  parseKeybindingOverrides,
  parseKeybindingWhenClauses,
  parseProfileState,
} from '@dockflow/lib/theme-stack';
import { memo, useEffect, useMemo, useState } from 'react';
import {
  advanceChordCapture,
  type ChordCaptureState,
} from '../../functions/keybinding-conflict/advance-chord-capture';
import { findDuplicateBindings } from '../../functions/keybinding-conflict/find-duplicate-bindings';
import {
  type BindingConflictResolution,
  resolveBindingConflict,
} from '../../functions/keybinding-conflict/resolve-binding-conflict';
import { KeybindingsJsonEditor } from './KeybindingsJsonEditor';

export const KeybindingsEditor = memo(function KeybindingsEditor() {
  const version = useKeybindingsVersion();
  const [view, setView] = useState<'list' | 'json'>('list');
  const [capturing, setCapturing] = useState<{
    commandId: string;
    state: ChordCaptureState;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [editingWhen, setEditingWhen] = useState<string | null>(null);
  const [whenDraft, setWhenDraft] = useState('');
  const [pendingConflict, setPendingConflict] = useState<{
    commandId: string;
    commandLabel: string;
    binding: string;
    previousBinding: string;
    conflicts: { id: string; label: string }[];
  } | null>(null);
  const grouped = useMemo(() => {
    void version;
    const query = search.trim().toLowerCase();
    const byCategory = new Map<string, ReturnType<typeof listCommands>>();
    for (const command of listCommands()) {
      if (query) {
        const haystack = [
          command.id,
          command.label,
          command.category,
          bindingFor(command.id),
          formatBinding(bindingFor(command.id)),
          whenClauseFor(command.id),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) continue;
      }
      const list = byCategory.get(command.category) ?? [];
      list.push(command);
      byCategory.set(command.category, list);
    }
    return [...byCategory.entries()];
  }, [search, version]);

  useEffect(() => {
    if (!capturing) return;
    setKeybindingCapture(true);
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const result =
        event.key === 'Escape' || event.key === 'Enter'
          ? advanceChordCapture(capturing.state, { key: event.key })
          : advanceChordCapture(capturing.state, { stroke: bindingFromEvent(event) ?? '' });
      if (result.kind === 'cancel') {
        setCapturing(null);
        return;
      }
      if (result.kind === 'pending') {
        if (result.state !== capturing.state) {
          setCapturing({ commandId: capturing.commandId, state: result.state });
        }
        return;
      }
      const binding = result.binding;
      const commandId = capturing.commandId;
      const conflicts = conflictsFor(binding, commandId);
      if (conflicts.length > 0) {
        setPendingConflict({
          commandId,
          commandLabel:
            listCommands().find((command) => command.id === commandId)?.label ?? commandId,
          binding,
          previousBinding: bindingFor(commandId),
          conflicts: conflicts.map((command) => ({ id: command.id, label: command.label })),
        });
        setCapturing(null);
        return;
      }
      updateSettingsValues({
        'keybindings.overrides': { ...getBindingOverrides(), [commandId]: binding },
      });
      setCapturing(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      setKeybindingCapture(false);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [capturing]);

  // Bindings the active profile stack sets (keybindings layer): a
  // reset pins the command's default so the user layer wins over the
  // profile, instead of deleting into the layer's binding.
  const stackBindings = () =>
    parseKeybindingOverrides(
      parseProfileState(getSettingsValues()['appearance.profileState']).base[
        'keybindings.overrides'
      ],
    );
  const resetBinding = (commandId: string) => {
    const next = { ...getBindingOverrides() };
    if (commandId in stackBindings()) {
      next[commandId] =
        listCommands().find((command) => command.id === commandId)?.defaultBinding ?? '';
    } else {
      delete next[commandId];
    }
    updateSettingsValues({ 'keybindings.overrides': next });
  };
  const stackWhenClauses = () =>
    parseKeybindingWhenClauses(
      parseProfileState(getSettingsValues()['appearance.profileState']).base[
        'keybindings.whenClauses'
      ],
    );
  const saveWhenClause = (commandId: string) => {
    const clause = whenDraft.trim();
    if (clause && !parseWhenClause(clause).ok) return;
    updateSettingsValues({
      'keybindings.whenClauses': { ...getWhenClauseOverrides(), [commandId]: clause },
    });
    setEditingWhen(null);
  };
  const resetWhenClause = (commandId: string) => {
    const next = { ...getWhenClauseOverrides() };
    const stack = stackWhenClauses();
    const stacked = stack[commandId];
    if (stacked !== undefined) next[commandId] = stacked;
    else delete next[commandId];
    updateSettingsValues({ 'keybindings.whenClauses': next });
  };
  const resetAllBindings = () => {
    const next: Record<string, string> = {};
    for (const commandId of Object.keys(stackBindings())) {
      next[commandId] =
        listCommands().find((command) => command.id === commandId)?.defaultBinding ?? '';
    }
    updateSettingsValues({
      'keybindings.overrides': next,
      'keybindings.whenClauses': stackWhenClauses(),
    });
  };
  const resolveConflict = (resolution: BindingConflictResolution) => {
    if (!pendingConflict) return;
    updateSettingsValues({
      'keybindings.overrides': resolveBindingConflict(
        getBindingOverrides(),
        pendingConflict.commandId,
        pendingConflict.binding,
        pendingConflict.conflicts.map((conflict) => conflict.id),
        resolution,
        pendingConflict.previousBinding,
      ),
    });
    setPendingConflict(null);
  };
  const duplicates = findDuplicateBindings(
    listCommands().map((command) => ({
      id: command.id,
      binding: bindingFor(command.id),
      whenClause: whenClauseFor(command.id),
    })),
  );
  const labelFor = (commandId: string) =>
    listCommands().find((command) => command.id === commandId)?.label ?? commandId;
  const unbind = (commandId: string) => {
    updateSettingsValues({
      'keybindings.overrides': { ...getBindingOverrides(), [commandId]: '' },
    });
  };

  return (
    <div className="box-border w-full min-w-0 max-w-4xl space-y-6 px-6 pt-5 pb-10 text-start">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-sm font-medium">Keybindings</h3>
          <p className="text-sm text-muted-foreground">
            Click a binding, then press the new key combination — a second combination makes a
            two-stroke chord, Enter commits a single stroke. Esc cancels. A when clause limits a
            binding to a context (e.g. <code>editorTextFocus</code>,{' '}
            <code>activePanelId == 'terminal'</code>); the same key can then mean different things
            in different contexts.
          </p>
          {view === 'list' ? (
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by command, id, key or when clause…"
              aria-label="Search keybindings"
              className="mt-3 max-w-md"
            />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            variant={view === 'list' ? 'default' : 'ghost'}
            size="sm"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            List
          </Button>
          <Button
            variant={view === 'json' ? 'default' : 'ghost'}
            size="sm"
            aria-pressed={view === 'json'}
            onClick={() => setView('json')}
          >
            keybindings.json
          </Button>
          <Button variant="ghost" size="sm" onClick={resetAllBindings}>
            <RotateCcw /> Reset all
          </Button>
        </div>
      </div>
      {view === 'json' ? <KeybindingsJsonEditor /> : null}
      {view === 'list' && pendingConflict ? (
        <Alert role="alertdialog" aria-label="Shortcut conflict">
          <AlertTitle>
            {formatBinding(pendingConflict.binding)} is already bound to{' '}
            {pendingConflict.conflicts.map((conflict) => conflict.label).join(', ')}
          </AlertTitle>
          <AlertDescription>
            Choose what happens to {pendingConflict.commandLabel} and the conflicting{' '}
            {pendingConflict.conflicts.length === 1 ? 'command' : 'commands'}.
          </AlertDescription>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => resolveConflict('replace')}>
              Replace (unbind {pendingConflict.conflicts.map((c) => c.label).join(', ')})
            </Button>
            {pendingConflict.conflicts.length === 1 && pendingConflict.previousBinding ? (
              <Button size="sm" variant="outline" onClick={() => resolveConflict('swap')}>
                Swap with {pendingConflict.conflicts[0]?.label}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCapturing({
                  commandId: pendingConflict.commandId,
                  state: { phase: 'awaiting-first' },
                });
                setPendingConflict(null);
              }}
            >
              Press different keys
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingConflict(null)}>
              Cancel
            </Button>
          </div>
        </Alert>
      ) : null}
      {view === 'list'
        ? grouped.map(([category, commands]) => (
            <div key={category} className="min-w-0 space-y-1">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {category}
              </p>
              {commands.map((command) => {
                const binding = bindingFor(command.id);
                const whenError =
                  editingWhen === command.id && whenDraft.trim()
                    ? parseWhenClause(whenDraft.trim())
                    : null;
                return (
                  <div
                    key={command.id}
                    className="min-w-0 rounded-md border border-border px-2 py-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 basis-48 truncate text-start text-sm">
                        {command.label}
                        <span className="ms-2 font-mono text-xs text-muted-foreground">
                          {command.id}
                        </span>
                        {whenClauseFor(command.id) ? (
                          <span className="ms-2 font-mono text-xs text-muted-foreground">
                            when: {whenClauseFor(command.id)}
                          </span>
                        ) : null}
                        {binding && duplicates.has(binding) ? (
                          <span className="ms-2 text-xs text-destructive">
                            Also bound to{' '}
                            {duplicates
                              .get(binding)
                              ?.filter((id) => id !== command.id)
                              .map(labelFor)
                              .join(', ')}
                          </span>
                        ) : null}
                      </span>
                      <Tip content="Copy command id">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 shrink-0"
                          aria-label={`Copy command id ${command.id}`}
                          onClick={() => void writeClipboardText(command.id, { history: false })}
                        >
                          <Copy className="size-3.5" />
                        </Button>
                      </Tip>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        onClick={() => {
                          setWhenDraft(whenClauseFor(command.id));
                          setEditingWhen(editingWhen === command.id ? null : command.id);
                        }}
                      >
                        When…
                      </Button>
                      <Button
                        variant={capturing?.commandId === command.id ? 'default' : 'outline'}
                        size="sm"
                        className="min-w-24 shrink-0 font-mono"
                        onClick={() => {
                          setPendingConflict(null);
                          setCapturing({
                            commandId: command.id,
                            state: { phase: 'awaiting-first' },
                          });
                        }}
                      >
                        {capturing?.commandId === command.id
                          ? capturing.state.phase === 'awaiting-second'
                            ? `${formatBinding(capturing.state.firstStroke)} then… (Enter = single)`
                            : 'Press keys…'
                          : binding
                            ? formatBinding(binding)
                            : 'Unbound'}
                      </Button>
                      {binding ? (
                        <Tip content="Unbind">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Unbind"
                            className="size-7 shrink-0"
                            onClick={() => unbind(command.id)}
                          >
                            <X className="size-3.5" />
                          </Button>
                        </Tip>
                      ) : null}
                      {isOverridden(command.id) ? (
                        <Tip content="Reset to default">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Reset to default"
                            className="size-7 shrink-0"
                            onClick={() => resetBinding(command.id)}
                          >
                            <RotateCcw className="size-3.5" />
                          </Button>
                        </Tip>
                      ) : null}
                    </div>
                    {editingWhen === command.id ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Input
                          value={whenDraft}
                          onChange={(event) => setWhenDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') saveWhenClause(command.id);
                            if (event.key === 'Escape') setEditingWhen(null);
                          }}
                          placeholder="editorTextFocus && !inputFocus"
                          aria-label={`When clause for ${command.label}`}
                          aria-invalid={whenError !== null && !whenError.ok}
                          className="min-w-0 flex-1 basis-64 font-mono text-xs"
                        />
                        <Button
                          size="sm"
                          disabled={whenError !== null && !whenError.ok}
                          onClick={() => saveWhenClause(command.id)}
                        >
                          Save
                        </Button>
                        {command.id in getWhenClauseOverrides() ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              resetWhenClause(command.id);
                              setEditingWhen(null);
                            }}
                          >
                            Reset clause
                          </Button>
                        ) : null}
                        <Button size="sm" variant="ghost" onClick={() => setEditingWhen(null)}>
                          Cancel
                        </Button>
                        {whenError !== null && !whenError.ok ? (
                          <span className="w-full text-xs text-destructive">{whenError.error}</span>
                        ) : (
                          <span className="w-full text-xs text-muted-foreground">
                            Empty means always active. Keys: editorTextFocus, inputFocus,
                            terminalFocus, sideBarVisible, panelVisible, auxiliaryBarVisible,
                            zenMode, activePanelId, openPanelIds.
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))
        : null}
    </div>
  );
});
