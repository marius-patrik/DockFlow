import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { applyXmlMapping } from '@/lib/document/apply-xml-mapping';
import { canEditContentControl } from '@/lib/document/can-edit-content-control';
import { collectContentControls } from '@/lib/document/collect-content-controls';
import { contentControlDisplayText } from '@/lib/document/content-control-display-text';
import {
  CONTENT_CONTROL_CATALOGUE,
  type ContentControl,
  type ContentControlKind,
  type ContentControlShowAs,
} from '@/lib/document/content-controls';
import { createContentControl } from '@/lib/document/create-content-control';
import { normalizeContentControl } from '@/lib/document/normalize-content-control';
import { normalizeProtect } from '@/lib/document/normalize-protect';
import { normalizeXmlMappingPath } from '@/lib/document/normalize-xml-mapping-path';
import { validateContentControl } from '@/lib/document/validate-content-control';

export const CONTENT_CONTROLS_SETTINGS_KEY = 'dockflow-document-content-controls';
export const CUSTOM_XML_KEY = 'dockflow-document-custom-xml';

export interface ContentControlsSettings {
  designMode: boolean;
}

export function loadContentControlsSettings(): ContentControlsSettings {
  try {
    const raw = JSON.parse(
      readScopedMirror(CONTENT_CONTROLS_SETTINGS_KEY) ?? '{}',
    ) as Partial<ContentControlsSettings>;
    return { designMode: raw.designMode === true };
  } catch (error) {
    ignoreCaughtError(
      'read document content controls settings',
      error,
      'unreadable content-control settings read as the defaults',
    );
    return { designMode: false };
  }
}

export function applyContentControlDesign(editor: Editor, designMode: boolean) {
  editor.view.dom.classList.toggle('content-control-design', designMode);
}

function loadCustomXml(): Record<string, string> {
  try {
    const raw = JSON.parse(readScopedMirror(CUSTOM_XML_KEY) ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(raw).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
  } catch (error) {
    ignoreCaughtError(
      'read document custom xml parts',
      error,
      'unreadable custom XML parts read as empty',
    );
    return {};
  }
}

function controlPositions(editor: Editor): Array<{ pos: number; control: ContentControl }> {
  const found: Array<{ pos: number; control: ContentControl }> = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'contentControl') {
      found.push({ pos, control: normalizeContentControl(node.attrs.control) });
    }
    return true;
  });
  return found;
}

/** Replace one top-level control (by id) through a normal transaction,
 * so the protection plugin still gates the change. */
export function updateContentControlById(
  editor: Editor,
  id: string,
  update: (control: ContentControl) => ContentControl,
): boolean {
  const target = controlPositions(editor).find((entry) => entry.control.id === id);
  if (!target) return false;
  const node = editor.state.doc.nodeAt(target.pos);
  if (!node) return false;
  editor.view.dispatch(
    editor.state.tr.setNodeMarkup(target.pos, undefined, {
      ...node.attrs,
      control: normalizeContentControl(update(target.control)),
    }),
  );
  return true;
}

/**
 * Content Controls bar (Word §11): insert gallery for the 10 kinds,
 * properties editor for the selected control, design-mode toggle and
 * the XML mapping pane (bind/unbind, value preview, sync both ways
 * against the document custom-XML value map).
 */
export function DocumentContentControlsBar({
  editor,
  onClose,
}: {
  editor: Editor;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0);
  const [designMode, setDesignMode] = useState(() => loadContentControlsSettings().designMode);

  useEffect(() => {
    const bump = () => setVersion((value) => value + 1);
    editor.on('update', bump);
    editor.on('selectionUpdate', bump);
    return () => {
      editor.off('update', bump);
      editor.off('selectionUpdate', bump);
    };
  }, [editor]);

  useEffect(() => {
    applyContentControlDesign(editor, designMode);
  }, [editor, designMode]);

  const inDocument = useMemo(
    () => (version >= 0 ? collectContentControls(editor.getJSON()) : []),
    [editor, version],
  );
  const selectedNode = editor.state.doc.nodeAt(editor.state.selection.from);
  const selected =
    selectedNode?.type.name === 'contentControl'
      ? normalizeContentControl(selectedNode.attrs.control)
      : null;
  const protect = (() => {
    try {
      return normalizeProtect(JSON.parse(readScopedMirror('dockflow-document-protect') ?? '{}'));
    } catch {
      return normalizeProtect({});
    }
  })();
  const propertiesEditable = selected
    ? canEditContentControl(protect, selected, 'edit-properties').allowed
    : false;
  const validation = selected ? validateContentControl(selected) : null;
  const mapped = inDocument.filter((entry) => entry.control.xmlMapping);

  const insert = (kind: ContentControlKind) => {
    const control = createContentControl(kind);
    editor.chain().focus().insertContent({ type: 'contentControl', attrs: { control } }).run();
    setVersion((value) => value + 1);
  };

  const patchSelected = (patch: Partial<ContentControl>) => {
    if (!selected) return;
    updateContentControlById(editor, selected.id, (control) => ({ ...control, ...patch }));
    setVersion((value) => value + 1);
  };

  const toggleDesignMode = () => {
    const next = !designMode;
    setDesignMode(next);
    writeScopedMirror(CONTENT_CONTROLS_SETTINGS_KEY, JSON.stringify({ designMode: next }));
  };

  const textField = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    width = 'w-36',
  ) => (
    <span className="flex items-center gap-1 text-xs">
      {label}
      <Input
        value={value}
        disabled={!propertiesEditable}
        aria-label={label}
        className={`h-6 ${width} text-xs`}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
  const checkField = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs">
      <input
        type="checkbox"
        checked={checked}
        disabled={!propertiesEditable}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );

  return (
    <div className="flex max-h-80 shrink-0 flex-col gap-2 overflow-auto border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">
          {t('document.contentControls.title', 'Content controls')}
        </span>
        {CONTENT_CONTROL_CATALOGUE.map((entry) => (
          <Button
            key={entry.kind}
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            disabled={protect.mode !== 'none'}
            onClick={() => insert(entry.kind)}
          >
            {t(`document.contentControls.kind.${entry.kind}`, entry.label)}
          </Button>
        ))}
        <Button
          size="sm"
          variant={designMode ? 'secondary' : 'ghost'}
          className="h-6 px-2 text-xs"
          onClick={toggleDesignMode}
        >
          {t('document.contentControls.designMode', 'Design mode')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {inDocument.length} {t('document.contentControls.inDocument', 'controls in document')}
        </span>
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>

      {selected ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium">
            {t('document.contentControls.properties', 'Properties')}:{' '}
            {t(`document.contentControls.kind.${selected.kind}`, selected.kind)}
          </span>
          {textField(t('document.contentControls.propTitle', 'Title'), selected.title, (value) =>
            patchSelected({ title: value }),
          )}
          {textField(t('document.contentControls.propTag', 'Tag'), selected.tag, (value) =>
            patchSelected({ tag: value }),
          )}
          {textField(
            t('document.contentControls.placeholder', 'Placeholder'),
            selected.placeholder,
            (value) => patchSelected({ placeholder: value }),
            'w-48',
          )}
          {checkField(
            t('document.contentControls.lockContent', 'Lock contents'),
            selected.lockContent,
            (value) => patchSelected({ lockContent: value }),
          )}
          {checkField(
            t('document.contentControls.lockDeletion', 'Lock deletion'),
            selected.lockDeletion,
            (value) => patchSelected({ lockDeletion: value }),
          )}
          {checkField(
            t('document.contentControls.cannotDelete', 'Cannot delete'),
            selected.cannotDelete,
            (value) => patchSelected({ cannotDelete: value }),
          )}
          {selected.kind === 'plain-text'
            ? checkField(
                t('document.contentControls.allowParagraphs', 'Allow paragraphs'),
                selected.allowParagraphs,
                (value) => patchSelected({ allowParagraphs: value }),
              )
            : null}
          <label className="flex items-center gap-1 text-xs">
            {t('document.contentControls.showAs', 'Show as')}
            <select
              aria-label={t('document.contentControls.showAs', 'Show as')}
              className="h-6 rounded border border-border bg-transparent px-1 text-xs"
              value={selected.showAs}
              disabled={!propertiesEditable}
              onChange={(event) =>
                patchSelected({ showAs: event.target.value as ContentControlShowAs })
              }
            >
              <option value="bounding-box">
                {t('document.contentControls.showBoundingBox', 'Bounding box')}
              </option>
              <option value="tags">
                {t('document.contentControls.showTags', 'Start/end tags')}
              </option>
              <option value="none">{t('document.contentControls.showNone', 'None')}</option>
            </select>
          </label>
          <span className="flex items-center gap-1 text-xs">
            {t('document.contentControls.colour', 'Colour')}
            <Input
              key={selected.id}
              defaultValue={selected.colour}
              disabled={!propertiesEditable}
              aria-label={t('document.contentControls.colour', 'Colour')}
              placeholder="#2f5597"
              className="h-6 w-20 font-mono text-xs"
              onChange={(event) => patchSelected({ colour: event.target.value })}
            />
          </span>
          {selected.kind === 'picture' ? (
            <>
              {textField(
                t('document.contentControls.pictureSrc', 'Picture'),
                selected.pictureSrc,
                (value) => patchSelected({ pictureSrc: value }),
                'w-56',
              )}
              {textField(
                t('document.contentControls.pictureAlt', 'Alt text'),
                selected.pictureAlt,
                (value) => patchSelected({ pictureAlt: value }),
              )}
            </>
          ) : null}
          {selected.kind === 'combo-box' || selected.kind === 'drop-down-list' ? (
            <label className="flex items-center gap-1 text-xs">
              {t('document.contentControls.options', 'Options')}
              <textarea
                key={selected.id}
                aria-label={t('document.contentControls.options', 'Options')}
                className="h-12 w-44 rounded border border-border bg-transparent px-1 text-xs"
                disabled={!propertiesEditable}
                defaultValue={selected.options.map((option) => option.value).join('\n')}
                onChange={(event) =>
                  patchSelected({
                    options: event.target.value
                      .split('\n')
                      .filter((line) => line.trim())
                      .map((line) => ({ label: line.trim(), value: line.trim() })),
                  })
                }
              />
            </label>
          ) : null}
          {validation && !validation.valid ? (
            <span className="text-xs text-destructive">
              {t('document.contentControls.validation', 'Invalid')}: {validation.errors.join(', ')}
            </span>
          ) : null}
          {!propertiesEditable ? (
            <span className="text-xs text-muted-foreground">
              {t(
                'document.contentControls.protectedNote',
                'Properties are locked while editing is restricted.',
              )}
            </span>
          ) : null}
        </div>
      ) : (
        <span className="text-xs text-muted-foreground">
          {t(
            'document.contentControls.selectHint',
            'Select a content control to edit its properties.',
          )}
        </span>
      )}

      <XmlMappingPane
        editor={editor}
        mapped={mapped}
        selected={selected}
        propertiesEditable={propertiesEditable}
        protectMode={protect.mode}
        patchSelected={patchSelected}
        onChanged={() => setVersion((value) => value + 1)}
      />
    </div>
  );
}

/** XML mapping pane: mapped controls, bind/unbind, sync both ways. */
function XmlMappingPane({
  editor,
  mapped,
  selected,
  propertiesEditable,
  protectMode,
  patchSelected,
  onChanged,
}: {
  editor: Editor;
  mapped: ReturnType<typeof collectContentControls>;
  selected: ContentControl | null;
  propertiesEditable: boolean;
  protectMode: string;
  patchSelected: (patch: Partial<ContentControl>) => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [customXml, setCustomXml] = useState<Record<string, string>>(loadCustomXml);
  const [bindPath, setBindPath] = useState('');
  const syncXml = (direction: 'to-controls' | 'to-xml') => {
    const result = applyXmlMapping(editor.getJSON(), customXml, direction);
    if (direction === 'to-controls') {
      const selection = editor.state.selection.from;
      editor.commands.setContent(result.doc as never);
      editor
        .chain()
        .focus()
        .setTextSelection(Math.min(selection, editor.state.doc.content.size))
        .run();
    } else {
      setCustomXml(result.customXml);
      writeScopedMirror(CUSTOM_XML_KEY, JSON.stringify(result.customXml));
    }
    onChanged();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium">
        {t('document.contentControls.xmlPane', 'XML mapping')}
      </span>
      {mapped.length ? (
        mapped.map((entry) => (
          <span key={entry.control.id} className="flex items-center gap-1 text-xs">
            <span className="font-mono">{entry.control.xmlMapping}</span>
            <span className="text-muted-foreground">
              {entry.control.title || entry.control.tag || entry.control.kind}:{' '}
              {contentControlDisplayText(entry.control) || '∅'}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              disabled={protectMode !== 'none'}
              onClick={() =>
                updateContentControlById(editor, entry.control.id, (control) => ({
                  ...control,
                  xmlMapping: '',
                }))
              }
            >
              {t('document.contentControls.xmlUnbind', 'Unbind')}
            </Button>
          </span>
        ))
      ) : (
        <span className="text-xs text-muted-foreground">
          {t('document.contentControls.xmlNone', 'No mapped controls.')}
        </span>
      )}
      {selected ? (
        <>
          <Input
            value={bindPath}
            disabled={!propertiesEditable}
            aria-label={t('document.contentControls.xmlPath', 'XML path')}
            placeholder="/invoice/customer/name"
            className="h-6 w-52 font-mono text-xs"
            onChange={(event) => setBindPath(event.target.value)}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs"
            disabled={!propertiesEditable || !normalizeXmlMappingPath(bindPath)}
            onClick={() => patchSelected({ xmlMapping: normalizeXmlMappingPath(bindPath) })}
          >
            {t('document.contentControls.xmlBind', 'Bind selected')}
          </Button>
        </>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-2 text-xs"
        disabled={protectMode !== 'none' && protectMode !== 'form-filling'}
        onClick={() => syncXml('to-controls')}
      >
        {t('document.contentControls.xmlSyncToControls', 'XML → controls')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-2 text-xs"
        onClick={() => syncXml('to-xml')}
      >
        {t('document.contentControls.xmlSyncToXml', 'Controls → XML')}
      </Button>
      <span className="font-mono text-xs text-muted-foreground">{JSON.stringify(customXml)}</span>
    </div>
  );
}
