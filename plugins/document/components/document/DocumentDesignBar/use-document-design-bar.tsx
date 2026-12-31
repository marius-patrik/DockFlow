/** Extracted from ../DocumentDesignBar.tsx (ratchet split): document design themes, colours and page setup hook. Behavior preserved verbatim. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import type { DocumentDesign, PageSetup, ThemeColours } from '@dockflow/lib/document-types';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_DOCUMENT_DESIGN,
  normalizeDocumentDesign,
  normalizeSavedThemes,
  parseThmxXml,
  SAVED_THEMES_STORAGE_KEY,
  type SavedTheme,
  themeToThmxXml,
} from '../../../functions/design';
import { downloadBytes } from '../../../functions/document';

/**
 * Transient Design bar (Word Design tab, parity §5): theme / colour /
 * font / effects / style-set / spacing galleries with live previews,
 * custom theme colours and fonts, saved themes + .thmx browse/save,
 * watermark gallery + custom text/picture, page colour and page
 * borders, print-background toggle, set-as-default and reset.
 * Engine: packages/client/src/lib/document/design.ts; contract
 * .agents/requirements/document-design.md. Applying writes pageSetup.design
 * (plus synced default font/size) through onPageSetup.
 */

export type DesignTab =
  | 'themes'
  | 'colours'
  | 'fonts'
  | 'effects'
  | 'styles'
  | 'spacing'
  | 'watermark'
  | 'background'
  | 'borders';
export function loadSavedThemes(): SavedTheme[] {
  try {
    return normalizeSavedThemes(JSON.parse(readScopedMirror(SAVED_THEMES_STORAGE_KEY) ?? '[]'));
  } catch (error) {
    ignoreCaughtError(
      'read document saved themes',
      error,
      'an unreadable saved-theme list reads as empty',
    );
    return [];
  }
}
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function useDocumentDesignBar({
  pageSetup,
  initialTab,
  onPageSetup,
  onOpenHeaderFooter,
  onClose,
}: {
  pageSetup: PageSetup;
  initialTab: DesignTab;
  onPageSetup: (setup: PageSetup) => void;
  onOpenHeaderFooter?: (() => void) | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<DesignTab>(initialTab);
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>(loadSavedThemes);
  const [saveName, setSaveName] = useState('');
  const [status, setStatus] = useState('');
  const [colourField, setColourField] = useState<keyof ThemeColours>('accent1');
  const themeFileRef = useRef<HTMLInputElement>(null);
  const watermarkFileRef = useRef<HTMLInputElement>(null);
  const backgroundFileRef = useRef<HTMLInputElement>(null);
  const design = pageSetup.design
    ? normalizeDocumentDesign(pageSetup.design)
    : DEFAULT_DOCUMENT_DESIGN;

  const apply = (next: DocumentDesign) =>
    onPageSetup({
      ...pageSetup,
      design: next,
      fontFamily: next.defaults.fontFamily,
      fontSizePt: next.defaults.fontSizePt,
    });
  const patch = (partial: Partial<DocumentDesign>) =>
    apply(normalizeDocumentDesign({ ...design, ...partial }));

  const persistSaved = (library: SavedTheme[]) => {
    setSavedThemes(library);
    try {
      writeScopedMirror(SAVED_THEMES_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // Library persistence is best-effort.
    }
  };

  const exportThmx = async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>',
    );
    zip.file(
      '_rels/.rels',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="theme/theme1.xml"/></Relationships>',
    );
    zip.file('theme/theme1.xml', themeToThmxXml(design));
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    downloadBytes(bytes, `${design.themeName || 'theme'}.thmx`, 'application/octet-stream');
    setStatus(t('document.designThemeSaved', 'Theme saved.'));
  };

  const importThmx = async (file: File) => {
    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const entry =
        zip.file('theme/theme1.xml') ??
        Object.values(zip.files).find((candidate) => /theme\d*\.xml$/.test(candidate.name));
      if (!entry) throw new Error('no theme part');
      const parsed = parseThmxXml(await entry.async('string'));
      if (!parsed) throw new Error('no scheme');
      apply({
        ...design,
        ...parsed,
        watermark: design.watermark,
        pageBackground: design.pageBackground,
        pageBorder: design.pageBorder,
      });
      setStatus(t('document.designThemeLoaded', 'Theme loaded.'));
    } catch {
      setStatus(t('document.designThemeInvalid', 'That file is not a readable .thmx theme.'));
    }
  };

  const preview = (colours: ThemeColours, heading: string, body: string, name: string) => (
    <span
      className="block rounded border bg-white p-2 text-start"
      style={{ background: colours.background }}
    >
      <span
        className="block text-sm font-semibold"
        style={{ color: colours.accent1, fontFamily: heading }}
      >
        {name}
      </span>
      <span className="block text-xs" style={{ color: colours.text, fontFamily: body }}>
        Aa Bb Cc
      </span>
      <span className="mt-1 flex gap-0.5">
        {[
          colours.accent1,
          colours.accent2,
          colours.accent3,
          colours.accent4,
          colours.accent5,
          colours.accent6,
        ].map((colour) => (
          <span key={colour} className="h-2.5 flex-1 rounded-sm" style={{ background: colour }} />
        ))}
      </span>
    </span>
  );

  const galleryButton = (
    key: string,
    checked: boolean,
    onSelect: () => void,
    content: React.ReactNode,
    label: string = key,
  ) => (
    <Button
      variant="ghost"
      size="none"
      key={key}
      type="button"
      aria-label={label}
      aria-pressed={checked}
      onClick={onSelect}
      className={`min-w-0 rounded-md p-1 text-start ${checked ? 'ring-2 ring-primary' : 'hover:bg-muted'}`}
    >
      {content}
    </Button>
  );

  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  const labelClass = 'flex items-center gap-2 text-sm';
  return {
    t,
    tab,
    setTab,
    savedThemes,
    saveName,
    setSaveName,
    status,
    setStatus,
    colourField,
    setColourField,
    themeFileRef,
    watermarkFileRef,
    backgroundFileRef,
    design,
    apply,
    patch,
    persistSaved,
    exportThmx,
    importThmx,
    preview,
    galleryButton,
    selectClass,
    labelClass,
    onOpenHeaderFooter,
    onClose,
  };
}
