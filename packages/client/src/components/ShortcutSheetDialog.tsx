import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShortcutChips } from '@/components/ShortcutChips';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { bindingFor } from '@/lib/binding-for';
import { formatBinding } from '@/lib/format-binding';
import { isOverridden } from '@/lib/is-overridden';
import { listCommands } from '@/lib/list-commands';
import { layoutKeyLabel } from '@/lib/locale-text/layout-key-label';
import { buildPrintableShortcutSheet } from '@/lib/shortcut-sheet/build-printable-shortcut-sheet';
import { groupShortcuts } from '@/lib/shortcut-sheet/group-shortcuts';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';

/**
 * Keyboard-shortcut cheat sheet (UX phase 3, §8/§16): generated from
 * the live keybinding registry, so it always shows current bindings
 * including user overrides. Opened by the `help.shortcuts` command
 * (`?` by default, rebindable) and the command palette.
 */
export function ShortcutSheetDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  useKeybindingsVersion();
  const [query, setQuery] = useState('');
  // Keyboard-layout-aware labels (§19): physical bindings relabelled
  // with the cap the user's layout prints (KeyY reads Z on QWERTZ).
  const [layout, setLayout] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    if (!open) return;
    const keyboard = (
      navigator as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }
    ).keyboard;
    void keyboard
      ?.getLayoutMap?.()
      .then((map) => setLayout(map))
      .catch(() => setLayout(null));
  }, [open]);
  const labelFor = useCallback(
    (commandId: string) => {
      const binding = bindingFor(commandId);
      return binding ? formatBinding(layoutKeyLabel(binding, layout)) : '';
    },
    [layout],
  );
  const groups = useMemo(
    () =>
      groupShortcuts(
        listCommands().map((command) => ({
          id: command.id,
          label: command.label,
          category: command.category,
          binding: bindingFor(command.id),
          bindingLabel: labelFor(command.id),
          overridden: isOverridden(command.id),
        })),
        query,
        i18n.language,
      ),
    [query, i18n.language, labelFor],
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {t('keyboardShortcuts', { defaultValue: 'Keyboard shortcuts' })}
          </DialogTitle>
          <DialogDescription>
            {t('keyboardShortcutsHint', {
              defaultValue:
                'Current bindings, including your changes. Rebind any of them in Settings.',
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input
            className="min-w-0 flex-1"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('searchShortcuts', { defaultValue: 'Search shortcuts…' })}
            aria-label={t('searchShortcuts', { defaultValue: 'Search shortcuts…' })}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => {
              const all = groupShortcuts(
                listCommands().map((command) => ({
                  id: command.id,
                  label: command.label,
                  category: command.category,
                  binding: bindingFor(command.id),
                  bindingLabel: labelFor(command.id),
                  overridden: isOverridden(command.id),
                })),
                '',
                i18n.language,
              );
              const html = buildPrintableShortcutSheet(
                all,
                t('keyboardShortcuts', { defaultValue: 'Keyboard shortcuts' }),
              );
              const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
              const printWindow = window.open(url, '_blank', 'noreferrer');
              printWindow?.addEventListener('load', () => printWindow.print());
              window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            }}
          >
            {t('printShortcuts', { defaultValue: 'Print' })}
          </Button>
        </div>
        <div className="grid max-h-[60dvh] gap-4 overflow-y-auto pe-1 sm:grid-cols-2">
          {groups.map((group) => (
            <section key={group.category} aria-label={group.category}>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {group.category}
              </h3>
              <ul className="grid gap-0.5">
                {group.entries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex min-h-7 items-center justify-between gap-3 rounded-md px-1.5 py-0.5 hover:bg-accent/60"
                  >
                    <span className="min-w-0 truncate text-sm">
                      {entry.label}
                      {entry.overridden ? (
                        <span className="ms-1.5 text-xs text-muted-foreground">
                          {t('shortcutCustomised', { defaultValue: '(customised)' })}
                        </span>
                      ) : null}
                    </span>
                    <ShortcutChips label={entry.bindingLabel} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('noShortcutsMatch', { defaultValue: 'No shortcuts match your search.' })}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
