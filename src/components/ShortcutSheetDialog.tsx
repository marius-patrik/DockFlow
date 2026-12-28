import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import {
  bindingFor,
  bindingLabel,
  isOverridden,
  listCommands,
  useKeybindingsVersion,
} from '@/lib/keybindings';
import { groupShortcuts } from '@/lib/shortcut-sheet/group-shortcuts';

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
  const { t } = useTranslation();
  useKeybindingsVersion();
  const [query, setQuery] = useState('');
  const groups = useMemo(
    () =>
      groupShortcuts(
        listCommands().map((command) => ({
          id: command.id,
          label: command.label,
          category: command.category,
          binding: bindingFor(command.id),
          bindingLabel: bindingLabel(command.id),
          overridden: isOverridden(command.id),
        })),
        query,
      ),
    [query],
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
        <Input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('searchShortcuts', { defaultValue: 'Search shortcuts…' })}
          aria-label={t('searchShortcuts', { defaultValue: 'Search shortcuts…' })}
        />
        <div className="grid max-h-[60dvh] gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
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
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          {t('shortcutCustomised', { defaultValue: '(customised)' })}
                        </span>
                      ) : null}
                    </span>
                    <Kbd className="shrink-0">{entry.bindingLabel}</Kbd>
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
import { ShortcutChips } from '@/components/ShortcutChips';
                    <ShortcutChips label={entry.bindingLabel} />
