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
import { Keyboard, Play, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
  assignShortcutBinding,
  DEFAULT_TEMPLATE,
  DOCUMENT_SHORTCUTS,
  effectiveBinding,
  findShortcutConflicts,
  formatShortcutBinding,
  isShortcutOverridden,
  keyAssignmentsText,
  keytipsFor,
  loadShortcutTemplateStore,
  mergedShortcutOverrides,
  removeShortcutBinding,
  resetAllShortcutBindings,
  resetShortcutBinding,
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutOverrides,
  type ShortcutPlatform,
  type ShortcutTemplateStore,
  saveShortcutTemplateStore,
  shortcutLabel,
import { bindingFromEvent, getBindingOverrides, setKeybindingCapture } from '@/lib/keybindings';
import { updateSettingsValues } from '@/lib/settings';
/** Every icon in this bar renders at this one size (icon max-3 rule). */
const ICON_SIZE = 14;
 * Shortcuts bar (Word §19): the Customize Keyboard dialog equivalent —
 * searchable catalogue of every Word shortcut, capture-to-assign,
 * remove/reset, conflict warning with steal-or-keep, per-template
 * assignment layers, Windows/macOS labels, ribbon keytip preview and
 * print key assignments. Default-template edits write the shell
 * `keybindings.overrides` settings record; named templates layer over
 * it in localStorage. Contract: docs/plans/document-keyboard-shortcuts.md.
export function DocumentShortcutsBar({
  onRun,
  onClose,
}: {
  onRun: (slug: string) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ShortcutCategory | 'all'>('all');
  const [platform, setPlatform] = useState<ShortcutPlatform>(() =>
    /Mac|iPhone|iPad/.test(navigator.platform) ? 'macos' : 'windows',
  const [store, setStore] = useState<ShortcutTemplateStore>(loadShortcutTemplateStore);
  const [newTemplate, setNewTemplate] = useState('');
  const [capturing, setCapturing] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    commandId: string;
    binding: string;
    holders: string[];
  } | null>(null);
  const [showKeytips, setShowKeytips] = useState(false);
  const [status, setStatus] = useState('');
  // biome-ignore lint/correctness/useExhaustiveDependencies: status bump re-reads settings overrides
  const overrides = useMemo(
    () => mergedShortcutOverrides(getBindingOverrides()),
    // Recompute whenever the template layer changes; settings edits in
    // this bar bump `status`, which re-renders with fresh overrides.
    [store, status],
  const conflicts = useMemo(() => findShortcutConflicts(overrides), [overrides]);
  const categoryLabel = (value: ShortcutCategory) => t(`document.shortcutCategory.${value}`, value);
  // biome-ignore lint/correctness/useExhaustiveDependencies: category labels follow locale
  const keytips = useMemo(
    () => keytipsFor(SHORTCUT_CATEGORIES.map((value) => categoryLabel(value))),
    [i18n.language],
  // biome-ignore lint/correctness/useExhaustiveDependencies: categoryLabel follows locale
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return DOCUMENT_SHORTCUTS.filter((shortcut) => {
      if (category !== 'all' && shortcut.category !== category) return false;
      if (!query) return true;
      const haystack = [
        shortcutLabel(shortcut, i18n.language),
        shortcut.labels.en,
        shortcut.id,
        categoryLabel(shortcut.category),
        formatShortcutBinding(effectiveBinding(shortcut, overrides), platform),
        effectiveBinding(shortcut, overrides),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [search, category, overrides, platform, i18n.language]);
  /** Persist a full override record into the active layer. */
  const persist = (next: ShortcutOverrides) => {
    if (store.active === DEFAULT_TEMPLATE) {
      updateSettingsValues({ 'keybindings.overrides': next });
    } else {
      const updated = {
        ...store,
        templates: { ...store.templates, [store.active]: next },
      };
      setStore(updated);
      saveShortcutTemplateStore(updated);
    }
    setStatus(t('document.shortcutsSaved', 'Shortcut assignments saved.'));
  const layerOverrides = (): ShortcutOverrides =>
    store.active === DEFAULT_TEMPLATE
      ? { ...getBindingOverrides() }
      : { ...(store.templates[store.active] ?? {}) };
  // biome-ignore lint/correctness/useExhaustiveDependencies: capture reads overrides at arm time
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
      const binding =
        event.key === 'Alt' && !event.ctrlKey && !event.metaKey && !event.shiftKey
          ? 'alt'
          : bindingFromEvent(event);
      if (!binding) return;
      const holders = DOCUMENT_SHORTCUTS.filter(
        (shortcut) =>
          shortcut.id !== capturing && effectiveBinding(shortcut, overrides) === binding,
      ).map((shortcut) => shortcutLabel(shortcut, i18n.language));
      if (holders.length) {
        setPendingConflict({ commandId: capturing, binding, holders });
      } else {
        persist(assignShortcutBinding(layerOverrides(), capturing, binding));
      }
      setCapturing(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      setKeybindingCapture(false);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [capturing]);
  const printAssignments = () => {
    const text = keyAssignmentsText(overrides, platform, i18n.language, categoryLabel);
    const frame = document.createElement('iframe');
    frame.style.display = 'none';
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write(
      `<title>${t('document.shortcutsPrintTitle', 'Key assignments')}</title><pre>${text.replace(/</g, '&lt;')}</pre>`,
    );
    doc.close();
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => frame.remove(), 1000);
  const switchTemplate = (name: string) => {
    const updated = { ...store, active: name };
    setStore(updated);
    saveShortcutTemplateStore(updated);
  const addTemplate = () => {
    const name = newTemplate.trim().slice(0, 60);
    if (!name || name === DEFAULT_TEMPLATE || store.templates[name]) return;
    const updated = {
      active: name,
      templates: { ...store.templates, [name]: {} },
    };
    setStore(updated);
    saveShortcutTemplateStore(updated);
    setNewTemplate('');
    <div className="flex flex-col gap-2 border-b border-border px-3 py-2" data-document-shortcuts>
        <Keyboard size={ICON_SIZE} aria-hidden />
        <span className="text-xs font-medium">
          {t('document.shortcutsTitle', 'Keyboard shortcuts')}
        </span>
          className="h-6 w-44 px-1 text-xs"
          placeholder={t('document.shortcutsSearch', 'Search commands or keys')}
          aria-label={t('document.shortcutsSearch', 'Search commands or keys')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        <select
          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
          aria-label={t('document.shortcutsCategory', 'Category')}
          value={category}
          onChange={(event) => setCategory(event.target.value as ShortcutCategory | 'all')}
          <option value="all">{t('document.shortcutsAllCategories', 'All categories')}</option>
          {SHORTCUT_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {categoryLabel(value)}
            </option>
          ))}
        </select>
        <select
          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
          aria-label={t('document.shortcutsTemplate', 'Save changes in')}
          value={store.active}
          onChange={(event) => switchTemplate(event.target.value)}
          <option value={DEFAULT_TEMPLATE}>{DEFAULT_TEMPLATE}</option>
          {Object.keys(store.templates).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
          className="h-6 w-32 px-1 text-xs"
          placeholder={t('document.shortcutsNewTemplate', 'New template')}
          aria-label={t('document.shortcutsNewTemplate', 'New template')}
          value={newTemplate}
          onChange={(event) => setNewTemplate(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') addTemplate();
          }}
        <Button type="button" size="sm" variant="ghost" onClick={addTemplate}>
          {t('document.shortcutsAddTemplate', 'Add template')}
        <select
          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
          aria-label={t('document.shortcutsPlatform', 'Key labels')}
          value={platform}
          onChange={(event) => setPlatform(event.target.value as ShortcutPlatform)}
          <option value="windows">Windows</option>
          <option value="macos">macOS</option>
        </select>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={showKeytips}
            onChange={(event) => setShowKeytips(event.target.checked)}
          {t('document.shortcutsKeytips', 'Ribbon keytips')}
        <span className="flex-1" />
        <Button type="button" size="sm" variant="ghost" onClick={printAssignments}>
          <Printer size={ICON_SIZE} aria-hidden />
          {t('document.shortcutsPrint', 'Print assignments')}
          variant="ghost"
          onClick={() => persist(resetAllShortcutBindings(layerOverrides()))}
          <RotateCcw size={ICON_SIZE} aria-hidden />
          {t('document.shortcutsResetAll', 'Reset all')}
        <button
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
          className="rounded p-1 hover:bg-muted"
          <HoverAnimatedIcon icon={XIcon} size={ICON_SIZE} />
        </button>
      {showKeytips ? (
        <fieldset
          className="flex flex-wrap gap-1"
          aria-label={t('document.shortcutsKeytips', 'Ribbon keytips')}
          {SHORTCUT_CATEGORIES.map((value, index) => (
            <span key={value} className="rounded border border-border px-1 text-xs">
              <kbd className="font-semibold">{keytips[index]}</kbd> {categoryLabel(value)}
            </span>
          ))}
        </fieldset>
      {pendingConflict ? (
        <div className="flex flex-wrap items-center gap-2 text-xs" role="alert">
          <span>
            {t('document.shortcutsConflict', '{{binding}} is already assigned to {{holders}}.', {
              binding: formatShortcutBinding(pendingConflict.binding, platform),
              holders: pendingConflict.holders.join(', '),
            })}
          <Button
            type="button"
            size="sm"
            onClick={() => {
              persist(
                assignShortcutBinding(
                  { ...layerOverrides(), ...overrides },
                  pendingConflict.commandId,
                  pendingConflict.binding,
                  true,
                ),
              );
              setPendingConflict(null);
            }}
          >
            {t('document.shortcutsSteal', 'Reassign anyway')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setPendingConflict(null)}>
            {t('document.shortcutsKeep', 'Keep existing')}
          </Button>
        </div>
      {conflicts.length ? (
        <p className="text-xs text-destructive" role="alert">
          {t('document.shortcutsConflicts', '{{count}} conflicting assignments.', {
            count: conflicts.length,
          })}
        </p>
      {capturing ? (
        <p className="text-xs">
          {t('document.shortcutsPressKey', 'Press the new shortcut, Esc to cancel.')}
        </p>
      {status ? <p className="text-xs text-muted-foreground">{status}</p> : null}
      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-xs">
          <tbody>
            {rows.map((shortcut) => {
              const binding = effectiveBinding(shortcut, overrides);
              const overridden = isShortcutOverridden(shortcut, overrides);
              return (
                <tr key={shortcut.id} className="border-b border-border/50">
                  <td className="py-0.5 pr-2">{shortcutLabel(shortcut, i18n.language)}</td>
                  <td className="py-0.5 pr-2 text-muted-foreground">
                    {categoryLabel(shortcut.category)}
                  <td className="py-0.5 pr-2">
                    <button
                      type="button"
                      className="rounded border border-border px-1 py-0.5 font-mono"
                      aria-label={t('document.shortcutsAssign', 'Assign shortcut for {{command}}', {
                        command: shortcutLabel(shortcut, i18n.language),
                      })}
                      onClick={() => setCapturing(shortcut.id)}
                    >
                      {capturing === shortcut.id
                        ? '…'
                        : binding
                          ? formatShortcutBinding(binding, platform)
                          : t('document.shortcutsUnassigned', 'Unassigned')}
                    </button>
                    {overridden ? (
                      <span className="ml-1 text-muted-foreground">
                        ({t('document.shortcutsCustom', 'custom')})
                  <td className="py-0.5">
                    <span className="flex gap-1">
                      <button
                        className="rounded p-1 hover:bg-muted"
                        aria-label={t('document.shortcutsRun', 'Run {{command}}', {
                          command: shortcutLabel(shortcut, i18n.language),
                        })}
                        onClick={() => onRun(shortcut.slug)}
                        <Play size={ICON_SIZE} aria-hidden />
                      </button>
                      <button
                        className="rounded p-1 hover:bg-muted"
                        aria-label={t(
                          'document.shortcutsRemove',
                          'Remove shortcut for {{command}}',
                          {
                            command: shortcutLabel(shortcut, i18n.language),
                          },
                        )}
                        onClick={() =>
                          persist(removeShortcutBinding(layerOverrides(), shortcut.id))
                        }
                        <Trash2 size={ICON_SIZE} aria-hidden />
                      </button>
                      <button
                        className="rounded p-1 hover:bg-muted"
                        aria-label={t('document.shortcutsReset', 'Reset shortcut for {{command}}', {
                          command: shortcutLabel(shortcut, i18n.language),
                        })}
                        onClick={() => persist(resetShortcutBinding(layerOverrides(), shortcut.id))}
                        <RotateCcw size={ICON_SIZE} aria-hidden />
                      </button>
                    </span>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">
            {t('document.shortcutsNoResults', 'No shortcuts match.')}
