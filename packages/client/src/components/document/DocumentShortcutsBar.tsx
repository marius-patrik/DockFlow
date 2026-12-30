import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { XIcon } from 'lucide-animated';
import { Keyboard, Play, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bindingFromEvent } from '@/lib/binding-from-event';
import { assignShortcutBinding } from '@/lib/document/assign-shortcut-binding';
import { effectiveBinding } from '@/lib/document/effective-binding';
import { findShortcutConflicts } from '@/lib/document/find-shortcut-conflicts';
import { formatShortcutBinding } from '@/lib/document/format-shortcut-binding';
import { isShortcutOverridden } from '@/lib/document/is-shortcut-overridden';
import { keyAssignmentsText } from '@/lib/document/key-assignments-text';
import {
  DEFAULT_TEMPLATE,
  DOCUMENT_SHORTCUTS,
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutOverrides,
  type ShortcutPlatform,
  type ShortcutTemplateStore,
} from '@/lib/document/keyboard-shortcuts';
import { keytipsFor } from '@/lib/document/keytips-for';
import { loadShortcutTemplateStore } from '@/lib/document/load-shortcut-template-store';
import { macBinding } from '@/lib/document/mac-binding';
import { mergedShortcutOverrides } from '@/lib/document/merged-shortcut-overrides';
import { normalizeBinding } from '@/lib/document/normalize-binding';
import { removeShortcutBinding } from '@/lib/document/remove-shortcut-binding';
import { resetAllShortcutBindings } from '@/lib/document/reset-all-shortcut-bindings';
import { resetShortcutBinding } from '@/lib/document/reset-shortcut-binding';
import { saveShortcutTemplateStore } from '@/lib/document/save-shortcut-template-store';
import { shortcutLabel } from '@/lib/document/shortcut-label';
import { getBindingOverrides } from '@/lib/get-binding-overrides';
import { setKeybindingCapture } from '@/lib/set-keybinding-capture';
import { updateSettingsValues } from '@/lib/update-settings-values';

/** Every icon in this bar renders at this one size (icon max-3 rule). */
const ICON_SIZE = 14;

/**
 * Shortcuts bar (Word §19): the Customize Keyboard dialog equivalent —
 * searchable catalogue of every Word shortcut, capture-to-assign,
 * remove/reset, conflict badges with steal-or-keep, per-template
 * assignment layers, Windows/macOS labels with the other platform's
 * equivalent alongside, ribbon keytip preview and print key
 * assignments (inline preview + print). Default-template edits write
 * the shell `keybindings.overrides` settings record; named templates
 * layer over it in localStorage. Contract:
 * .agents/notes/requirements/document-keyboard-shortcuts.md.
 * Form follows function.
 */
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
  );
  const [store, setStore] = useState<ShortcutTemplateStore>(loadShortcutTemplateStore);
  const [newTemplate, setNewTemplate] = useState('');
  const [capturing, setCapturing] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    commandId: string;
    binding: string;
    holders: string[];
  } | null>(null);
  const [showKeytips, setShowKeytips] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [status, setStatus] = useState('');

  const overrides = useMemo(
    () => {
      void [store, status]; // trigger only: status bump re-reads settings overrides
      return mergedShortcutOverrides(getBindingOverrides());
    },
    // Recompute whenever the template layer changes; settings edits in
    // this bar bump `status`, which re-renders with fresh overrides.
    [store, status],
  );
  const conflicts = useMemo(() => findShortcutConflicts(overrides), [overrides]);
  const conflictIds = useMemo(
    () => new Set(conflicts.flatMap((conflict) => conflict.commandIds)),
    [conflicts],
  );
  const categoryLabel = useCallback(
    (value: ShortcutCategory) => t(`document.shortcutCategory.${value}`, value),
    [t],
  );
  const keytips = useMemo(
    () => keytipsFor(SHORTCUT_CATEGORIES.map((value) => categoryLabel(value))),
    [categoryLabel],
  );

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
  }, [search, category, overrides, platform, i18n.language, categoryLabel]);

  /** Persist a full override record into the active layer. */
  const persist = useCallback(
    (next: ShortcutOverrides) => {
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
    },
    [store, t],
  );

  const layerOverrides = useCallback(
    (): ShortcutOverrides =>
      store.active === DEFAULT_TEMPLATE
        ? { ...getBindingOverrides() }
        : { ...(store.templates[store.active] ?? {}) },
    [store],
  );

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
  }, [capturing, overrides, i18n.language, persist, layerOverrides]);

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
  };

  const switchTemplate = (name: string) => {
    const updated = { ...store, active: name };
    setStore(updated);
    saveShortcutTemplateStore(updated);
  };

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
  };

  return (
    <div className="flex flex-col gap-2 border-b border-border px-3 py-2" data-document-shortcuts>
      <div className="flex flex-wrap items-center gap-2">
        <Keyboard size={ICON_SIZE} aria-hidden />
        <span className="text-xs font-medium">
          {t('document.shortcutsTitle', 'Keyboard shortcuts')}
        </span>
        <Input
          className="h-6 w-44 px-1 text-xs"
          placeholder={t('document.shortcutsSearch', 'Search commands or keys')}
          aria-label={t('document.shortcutsSearch', 'Search commands or keys')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
          aria-label={t('document.shortcutsCategory', 'Category')}
          value={category}
          onChange={(event) => setCategory(event.target.value as ShortcutCategory | 'all')}
        >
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
        >
          <option value={DEFAULT_TEMPLATE}>{DEFAULT_TEMPLATE}</option>
          {Object.keys(store.templates).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <Input
          className="h-6 w-32 px-1 text-xs"
          placeholder={t('document.shortcutsNewTemplate', 'New template')}
          aria-label={t('document.shortcutsNewTemplate', 'New template')}
          value={newTemplate}
          onChange={(event) => setNewTemplate(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') addTemplate();
          }}
        />
        <Button type="button" size="sm" variant="ghost" onClick={addTemplate}>
          {t('document.shortcutsAddTemplate', 'Add template')}
        </Button>
        <select
          className="rounded border border-border bg-transparent px-1 py-0.5 text-xs"
          aria-label={t('document.shortcutsPlatform', 'Key labels')}
          value={platform}
          onChange={(event) => setPlatform(event.target.value as ShortcutPlatform)}
        >
          <option value="windows">Windows</option>
          <option value="macos">macOS</option>
        </select>
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={showKeytips}
            onChange={(event) => setShowKeytips(event.target.checked)}
          />
          {t('document.shortcutsKeytips', 'Ribbon keytips')}
        </label>
        <span className="flex-1" />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShowPrintPreview((open) => !open)}
        >
          {t('document.shortcutsPrintTitle', 'Key assignments')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={printAssignments}>
          <Printer size={ICON_SIZE} aria-hidden />
          {t('document.shortcutsPrint', 'Print assignments')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => persist(resetAllShortcutBindings(layerOverrides()))}
        >
          <RotateCcw size={ICON_SIZE} aria-hidden />
          {t('document.shortcutsResetAll', 'Reset all')}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
          className="rounded p-1 hover:bg-muted"
        >
          <HoverAnimatedIcon icon={XIcon} size={ICON_SIZE} />
        </Button>
      </div>

      {showKeytips ? (
        <fieldset
          className="flex flex-wrap gap-1"
          aria-label={t('document.shortcutsKeytips', 'Ribbon keytips')}
        >
          {SHORTCUT_CATEGORIES.map((value, index) => (
            <span key={value} className="rounded border border-border px-1 text-xs">
              <kbd className="font-semibold">{keytips[index]}</kbd> {categoryLabel(value)}
            </span>
          ))}
        </fieldset>
      ) : null}

      {showPrintPreview ? (
        <pre className="max-h-40 overflow-auto rounded border border-border p-2 text-xs">
          {keyAssignmentsText(overrides, platform, i18n.language, categoryLabel)}
        </pre>
      ) : null}

      {pendingConflict ? (
        <div className="flex flex-wrap items-center gap-2 text-xs" role="alert">
          <span>
            {t('document.shortcutsConflict', '{{binding}} is already assigned to {{holders}}.', {
              binding: formatShortcutBinding(pendingConflict.binding, platform),
              holders: pendingConflict.holders.join(', '),
            })}
          </span>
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
      ) : null}
      {conflicts.length ? (
        <p className="text-xs text-destructive" role="alert">
          {t('document.shortcutsConflicts', '{{count}} conflicting assignments.', {
            count: conflicts.length,
          })}
        </p>
      ) : null}
      {capturing ? (
        <p className="text-xs">
          {t('document.shortcutsPressKey', 'Press the new shortcut, Esc to cancel.')}
        </p>
      ) : null}
      {status ? <p className="text-xs text-muted-foreground">{status}</p> : null}

      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-xs">
          <tbody>
            {rows.map((shortcut) => {
              const binding = effectiveBinding(shortcut, overrides);
              const overridden = isShortcutOverridden(shortcut, overrides);
              return (
                <tr key={shortcut.id} className="border-b border-border/50">
                  <td className="py-0.5 pe-2">{shortcutLabel(shortcut, i18n.language)}</td>
                  <td className="py-0.5 pe-2 text-muted-foreground">
                    {categoryLabel(shortcut.category)}
                  </td>
                  <td className="py-0.5 pe-2">
                    <Button
                      variant="outline"
                      size="default"
                      type="button"
                      className="rounded border border-border px-1 py-0.5 font-mono"
                      aria-label={`${t('document.shortcutsAssign', 'Assign')}: ${shortcutLabel(shortcut, i18n.language)}`}
                      onClick={() => setCapturing(shortcut.id)}
                    >
                      {capturing === shortcut.id
                        ? t('document.shortcutsPressKeys', 'Press keys…')
                        : binding
                          ? formatShortcutBinding(binding, platform)
                          : t('document.shortcutsUnassigned', 'Unassigned')}
                    </Button>
                    {binding ? (
                      <span className="ms-1 text-muted-foreground">
                        (
                        {platform === 'windows'
                          ? `${t('document.shortcutsMac', 'macOS')}: ${macBinding(binding)}`
                          : `Windows: ${normalizeBinding(binding) ?? binding}`}
                        )
                      </span>
                    ) : null}
                    {overridden ? (
                      <span className="ms-1 text-muted-foreground">
                        ({t('document.shortcutsCustom', 'custom')})
                      </span>
                    ) : null}
                    {conflictIds.has(shortcut.id) ? (
                      <span className="ms-1 text-destructive">
                        {t('document.shortcutsConflict', 'Conflict')}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-0.5">
                    <span className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        className="rounded p-1 hover:bg-muted"
                        aria-label={t('document.shortcutsRun', 'Run {{command}}', {
                          command: shortcutLabel(shortcut, i18n.language),
                        })}
                        onClick={() => onRun(shortcut.slug)}
                      >
                        <Play size={ICON_SIZE} aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        className="rounded p-1 hover:bg-muted"
                        aria-label={`${t('document.shortcutsRemove', 'Remove shortcut')}: ${shortcutLabel(shortcut, i18n.language)}`}
                        onClick={() =>
                          persist(removeShortcutBinding(layerOverrides(), shortcut.id))
                        }
                      >
                        <Trash2 size={ICON_SIZE} aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        className="rounded p-1 hover:bg-muted"
                        aria-label={`${t('reset', 'Reset')}: ${shortcutLabel(shortcut, i18n.language)}`}
                        onClick={() => persist(resetShortcutBinding(layerOverrides(), shortcut.id))}
                      >
                        <RotateCcw size={ICON_SIZE} aria-hidden />
                      </Button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">
            {t('document.shortcutsNoResults', 'No shortcuts match.')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
