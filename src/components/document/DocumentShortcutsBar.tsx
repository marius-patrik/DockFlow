import { XIcon } from 'lucide-animated';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  assignShortcut,
  bindingFromKeyboardEvent,
  deserializeAssignments,
  macBinding,
  printKeyAssignments,
  removeShortcut,
  resetShortcuts,
  resolveAssignments,
  type ShortcutAssignments,
  searchShortcuts,
  serializeAssignments,
  shortcutConflicts,
} from '@/lib/document/keyboard-shortcuts';

export const SHORTCUTS_SETTINGS_KEY = 'dockflow-document-shortcuts';

export function loadShortcutAssignments(): ShortcutAssignments {
  try {
    return deserializeAssignments(localStorage.getItem(SHORTCUTS_SETTINGS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveShortcutAssignments(assignments: ShortcutAssignments): void {
  try {
    localStorage.setItem(SHORTCUTS_SETTINGS_KEY, serializeAssignments(assignments));
  } catch {
    // Storage full/blocked: assignments stay in memory for the session.
  }
}

/**
 * Word Customize Keyboard dialog equivalent (§19): searchable
 * catalogue, capture-to-assign, remove/reset per template, conflict
 * badges, macOS equivalents and the print key-assignments listing.
 * Form follows function.
 */
export function DocumentShortcutsBar({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [assignments, setAssignments] = useState<ShortcutAssignments>(loadShortcutAssignments);
  const [template, setTemplate] = useState('Normal');
  const [query, setQuery] = useState('');
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [showPrint, setShowPrint] = useState(false);

  const resolved = useMemo(
    () => resolveAssignments(assignments, template),
    [assignments, template],
  );
  const conflicts = useMemo(
    () => shortcutConflicts(assignments, template),
    [assignments, template],
  );
  const conflictIds = useMemo(
    () => new Set(conflicts.flatMap((conflict) => conflict.shortcutIds)),
    [conflicts],
  );
  const visibleIds = useMemo(
    () => new Set(searchShortcuts(query).map((entry) => entry.id)),
    [query],
  );
  const visible = resolved.filter((entry) => visibleIds.has(entry.id));

  const update = (next: ShortcutAssignments) => {
    setAssignments(next);
    saveShortcutAssignments(next);
  };

  return (
    <div className="flex max-h-72 flex-col gap-2 border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.shortcuts', 'Keyboard shortcuts')}</span>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('document.shortcutsSearch', 'Search shortcuts…')}
          className="h-7 w-48 text-xs"
        />
        <label htmlFor="document-shortcuts-template" className="flex items-center gap-1 text-xs">
          {t('document.shortcutsTemplate', 'Template')}
          <Input
            id="document-shortcuts-template"
            value={template}
            onChange={(event) => setTemplate(event.target.value || 'Normal')}
            className="h-7 w-28 text-xs"
          />
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => update(resetShortcuts(assignments, template))}
        >
          {t('document.shortcutsReset', 'Reset all')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowPrint((open) => !open)}
        >
          {t('document.shortcutsPrint', 'Print key assignments')}
        </Button>
        {conflicts.length > 0 ? (
          <span className="text-xs text-destructive">
            {t('document.shortcutsConflict', 'Conflict')}: {conflicts.length}
          </span>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} />
        </Button>
      </div>
      {showPrint ? (
        <pre className="max-h-40 overflow-auto rounded border border-border p-2 text-xs">
          {printKeyAssignments(assignments, template)
            .map((entry) => `${entry.keys}\t${entry.command}`)
            .join('\n')}
        </pre>
      ) : null}
      <div className="min-h-0 flex-1 overflow-auto">
        {visible.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('document.shortcutsNone', 'No shortcuts match')}
          </p>
        ) : (
          <table className="w-full text-xs">
            <tbody>
              {visible.map((entry) => (
                <tr key={entry.id} className="border-b border-border/50">
                  <td className="py-1 pr-2 text-muted-foreground">{entry.category}</td>
                  <td className="py-1 pr-2">{entry.label}</td>
                  <td className="py-1 pr-2 font-mono">
                    {entry.effectiveBinding ?? '—'}
                    {entry.effectiveBinding ? (
                      <span className="text-muted-foreground">
                        {' '}
                        ({t('document.shortcutsMac', 'macOS')}: {macBinding(entry.effectiveBinding)}
                        )
                      </span>
                    ) : null}
                    {conflictIds.has(entry.id) ? (
                      <span className="text-destructive">
                        {' '}
                        {t('document.shortcutsConflict', 'Conflict')}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-1">
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCapturingId(entry.id)}
                        onKeyDown={(event) => {
                          if (capturingId !== entry.id) return;
                          event.preventDefault();
                          const binding = bindingFromKeyboardEvent(event);
                          if (binding) {
                            update(
                              assignShortcut(assignments, template, entry.id, binding).assignments,
                            );
                            setCapturingId(null);
                          }
                        }}
                      >
                        {capturingId === entry.id
                          ? t('document.shortcutsPressKeys', 'Press keys…')
                          : t('document.shortcutsAssign', 'Assign')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => update(removeShortcut(assignments, template, entry.id))}
                      >
                        {t('document.shortcutsRemove', 'Remove')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
