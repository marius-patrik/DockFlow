import { memo, useEffect, useMemo, useState } from 'react';
import { RotateCcw, X } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { findDuplicateBindings } from '@/lib/keybinding-conflict/find-duplicate-bindings';
import {
  type BindingConflictResolution,
  resolveBindingConflict,
} from '@/lib/keybinding-conflict/resolve-binding-conflict';
import {
  bindingFor,
  bindingFromEvent,
  conflictsFor,
  formatBinding,
  getBindingOverrides,
  isOverridden,
  listCommands,
  setKeybindingCapture,
  useKeybindingsVersion,
} from '@/lib/keybindings';
import { getSettingsValues, updateSettingsValues } from '@/lib/settings';
import { parseKeybindingOverrides, parseProfileState } from '@/lib/theme-stack';

export const KeybindingsEditor = memo(function KeybindingsEditor() {
  useKeybindingsVersion();
  const [capturing, setCapturing] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    commandId: string;
    commandLabel: string;
    binding: string;
    previousBinding: string;
    conflicts: { id: string; label: string }[];
  } | null>(null);
  const grouped = useMemo(() => {
    const byCategory = new Map<string, ReturnType<typeof listCommands>>();
    for (const command of listCommands()) {
      const list = byCategory.get(command.category) ?? [];
      list.push(command);
      byCategory.set(command.category, list);
    }
    return [...byCategory.entries()];
  }, []);

  useEffect(() => {
    if (!capturing) return;
    setKeybindingCapture(true);
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturing(null);
        return;
      }
      const binding = bindingFromEvent(event);
      if (!binding) return;
      const conflicts = conflictsFor(binding, capturing);
      if (conflicts.length > 0) {
        setPendingConflict({
          commandId: capturing,
          commandLabel:
            listCommands().find((command) => command.id === capturing)?.label ?? capturing,
          binding,
          previousBinding: bindingFor(capturing),
          conflicts: conflicts.map((command) => ({ id: command.id, label: command.label })),
        });
        setCapturing(null);
        return;
      }
      updateSettingsValues({
        'keybindings.overrides': { ...getBindingOverrides(), [capturing]: binding },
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
  const resetAllBindings = () => {
    const next: Record<string, string> = {};
    for (const commandId of Object.keys(stackBindings())) {
      next[commandId] =
        listCommands().find((command) => command.id === commandId)?.defaultBinding ?? '';
    }
    updateSettingsValues({ 'keybindings.overrides': next });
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
    listCommands().map((command) => ({ id: command.id, binding: bindingFor(command.id) })),
  );
  const labelFor = (commandId: string) =>
    listCommands().find((command) => command.id === commandId)?.label ?? commandId;
  const unbind = (commandId: string) => {
    updateSettingsValues({
      'keybindings.overrides': { ...getBindingOverrides(), [commandId]: '' },
    });
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-6 pt-5 pb-10">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Keybindings</h3>
          <p className="text-sm text-muted-foreground">
            Click a binding, then press the new key combination. Esc cancels.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={resetAllBindings}>
          <RotateCcw /> Reset all
        </Button>
      </div>
      {pendingConflict ? (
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
                Swap with {pendingConflict.conflicts[0].label}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCapturing(pendingConflict.commandId);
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
      {grouped.map(([category, commands]) => (
        <div key={category} className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {category}
          </p>
          {commands.map((command) => {
            const binding = bindingFor(command.id);
            return (
              <div
                key={command.id}
                className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
              >
                <span className="min-w-0 flex-1 truncate text-sm">
                  {command.label}
                  {binding && duplicates.has(binding) ? (
                    <span className="ml-2 text-xs text-destructive">
                      Also bound to{' '}
                      {duplicates
                        .get(binding)
                        ?.filter((id) => id !== command.id)
                        .map(labelFor)
                        .join(', ')}
                    </span>
                  ) : null}
                </span>
                <Button
                  variant={capturing === command.id ? 'default' : 'outline'}
                  size="sm"
                  className="min-w-24 font-mono"
                  onClick={() => {
                    setPendingConflict(null);
                    setCapturing(command.id);
                  }}
                >
                  {capturing === command.id
                    ? 'Press keys…'
                    : binding
                      ? formatBinding(binding)
                      : 'Unbound'}
                </Button>
                {binding ? (
                  <Tip content="Unbind">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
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
                      className="size-7"
                      onClick={() => resetBinding(command.id)}
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  </Tip>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});
