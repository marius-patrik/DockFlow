import { XIcon } from 'lucide-animated';
import { useRef, useState } from 'react';
import { HexColorPicker } from 'react-colorful';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { downloadBytes } from '@/lib/document';
import { FONT_FAMILIES } from '@/lib/document/character-format';
import {
  applyColourSet,
  applyFontPair,
  applySpacingSet,
  BACKGROUND_PATTERNS,
  BACKGROUND_TEXTURES,
  BORDER_ART,
  COLOUR_SETS,
  DEFAULT_DESIGN_STORAGE_KEY,
  DEFAULT_DOCUMENT_DESIGN,
  DOCUMENT_THEMES,
  designFromTheme,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  normalizeSavedThemes,
  parseThmxXml,
  SAVED_THEMES_STORAGE_KEY,
  type SavedTheme,
  SPACING_SETS,
  STYLE_SETS,
  saveThemeToLibrary,
  themeToThmxXml,
  WATERMARK_GALLERY,
} from '@/lib/document/design';
import type { DocumentDesign, PageSetup, ThemeColours } from '@/lib/document-types';

/**
 * Transient Design bar (Word Design tab, parity §5): theme / colour /
 * font / effects / style-set / spacing galleries with live previews,
 * custom theme colours and fonts, saved themes + .thmx browse/save,
 * watermark gallery + custom text/picture, page colour and page
 * borders, print-background toggle, set-as-default and reset.
 * Engine: src/lib/document/design.ts; contract
 * docs/plans/document-design.md. Applying writes pageSetup.design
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

const TABS: DesignTab[] = [
  'themes',
  'colours',
  'fonts',
  'effects',
  'styles',
  'spacing',
  'watermark',
  'background',
  'borders',
];

const COLOUR_FIELDS: Array<keyof ThemeColours> = [
  'text',
  'background',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hyperlink',
  'followedHyperlink',
];

function loadSavedThemes(): SavedTheme[] {
  try {
    return normalizeSavedThemes(JSON.parse(localStorage.getItem(SAVED_THEMES_STORAGE_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function loadDefaultDesign(): DocumentDesign | null {
  try {
    const raw = localStorage.getItem(DEFAULT_DESIGN_STORAGE_KEY);
    return raw ? normalizeDocumentDesign(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function DocumentDesignBar({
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
      localStorage.setItem(SAVED_THEMES_STORAGE_KEY, JSON.stringify(library));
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
      className="block rounded border bg-white p-2 text-left"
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
  ) => (
    <button
      key={key}
      type="button"
      aria-pressed={checked}
      onClick={onSelect}
      className={`min-w-0 rounded-md p-1 text-left ${checked ? 'ring-2 ring-primary' : 'hover:bg-muted'}`}
    >
      {content}
    </button>
  );

  const selectClass = 'h-8 rounded-md border bg-background px-2 text-sm';
  const labelClass = 'flex items-center gap-2 text-sm';

  return (
    <div className="border-b bg-muted/30 px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <span className="mr-2 text-sm font-semibold">{t('document.design', 'Design')}</span>
        {TABS.map((id) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? 'default' : 'ghost'}
            className="h-7 text-xs"
            onClick={() => setTab(id)}
          >
            {t(`document.designTab.${id}`, id)}
          </Button>
        ))}
        <span className="flex-1" />
        {onOpenHeaderFooter ? (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onOpenHeaderFooter}>
            {t('document.designHeaderFooter', 'Header/footer designs')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => {
            try {
              localStorage.setItem(DEFAULT_DESIGN_STORAGE_KEY, JSON.stringify(design));
            } catch {
              // best-effort
            }
            setStatus(t('document.designSetDefaultDone', 'Set as default for new documents.'));
          }}
        >
          {t('document.designSetDefault', 'Set as default')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(loadDefaultDesign() ?? DEFAULT_DOCUMENT_DESIGN)}
        >
          {t('document.designReset', 'Reset to theme defaults')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="size-7 p-0"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} size={16} />
        </Button>
      </div>

      {tab === 'themes' ? (
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {DOCUMENT_THEMES.map((theme) =>
              galleryButton(
                theme.id,
                design.themeId === theme.id,
                () => apply(designFromTheme(theme, design)),
                preview(theme.colours, theme.fonts.heading, theme.fonts.body, theme.name),
              ),
            )}
            {savedThemes.map((saved) =>
              galleryButton(
                saved.id,
                design.themeName === saved.name && design.themeId === 'custom',
                () =>
                  apply({
                    ...design,
                    ...saved.design,
                    watermark: design.watermark,
                    pageBackground: design.pageBackground,
                    pageBorder: design.pageBorder,
                  }),
                preview(
                  saved.design.colours,
                  saved.design.fonts.heading,
                  saved.design.fonts.body,
                  saved.name,
                ),
              ),
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 w-44 text-sm"
              placeholder={t('document.designThemeName', 'Theme name')}
              value={saveName}
              onChange={(event) => setSaveName(event.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => {
                persistSaved(saveThemeToLibrary(savedThemes, saveName || design.themeName, design));
                setStatus(t('document.designThemeSaved', 'Theme saved.'));
              }}
            >
              {t('document.designSaveTheme', 'Save current theme')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => void exportThmx()}
            >
              {t('document.designExportThmx', 'Export .thmx')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => themeFileRef.current?.click()}
            >
              {t('document.designBrowseThmx', 'Browse custom theme (.thmx)')}
            </Button>
            <input
              ref={themeFileRef}
              type="file"
              accept=".thmx"
              className="hidden"
              aria-label={t('document.designBrowseThmx', 'Browse custom theme (.thmx)')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importThmx(file);
                event.target.value = '';
              }}
            />
            {savedThemes.map((saved) => (
              <Button
                key={`delete-${saved.id}`}
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => persistSaved(savedThemes.filter((theme) => theme.id !== saved.id))}
              >
                {t('document.designDeleteTheme', {
                  name: saved.name,
                  defaultValue: `Delete ${saved.name}`,
                })}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'colours' ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
            {COLOUR_SETS.map((set) =>
              galleryButton(
                set.id,
                design.colours.accent1 === set.colours.accent1 &&
                  design.colours.text === set.colours.text,
                () => apply(applyColourSet(design, set)),
                preview(set.colours, design.fonts.heading, design.fonts.body, set.name),
              ),
            )}
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div className="grid gap-1">
              {COLOUR_FIELDS.map((field) => (
                <button
                  key={field}
                  type="button"
                  onClick={() => setColourField(field)}
                  className={`flex items-center gap-2 rounded px-2 py-1 text-left text-sm ${colourField === field ? 'bg-muted' : ''}`}
                >
                  <span
                    className="size-4 rounded border"
                    style={{ background: design.colours[field] }}
                  />
                  {t(`document.designColour.${field}`, field)}
                  <span className="text-xs text-muted-foreground">{design.colours[field]}</span>
                </button>
              ))}
            </div>
            <HexColorPicker
              color={design.colours[colourField]}
              onChange={(value) =>
                patch({
                  themeId: 'custom',
                  colours: { ...design.colours, [colourField]: value },
                })
              }
            />
          </div>
        </div>
      ) : null}

      {tab === 'fonts' ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {FONT_PAIRS.map((pair) =>
              galleryButton(
                pair.id,
                design.fonts.heading === pair.heading && design.fonts.body === pair.body,
                () => apply(applyFontPair(design, pair)),
                preview(design.colours, pair.heading, pair.body, pair.name),
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            {(['heading', 'body'] as const).map((slot) => (
              <label key={slot} className={labelClass}>
                {t(`document.designFont.${slot}`, slot)}
                <select
                  className={selectClass}
                  value={design.fonts[slot]}
                  onChange={(event) =>
                    patch({
                      themeId: 'custom',
                      fonts: { ...design.fonts, [slot]: event.target.value },
                      defaults:
                        slot === 'body'
                          ? { ...design.defaults, fontFamily: event.target.value }
                          : design.defaults,
                    })
                  }
                >
                  {FONT_FAMILIES.map((family) => (
                    <option key={family.name} value={family.name}>
                      {family.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label className={labelClass} htmlFor="design-number-1">
              {t('document.designDefaultSize', 'Default size pt')}
              <NumericInput
                id="design-number-1"
                value={design.defaults.fontSizePt}
                min={6}
                max={36}
                step={0.5}
                onChange={(value) => patch({ defaults: { ...design.defaults, fontSizePt: value } })}
                aria-label={t('document.designDefaultSize', 'Default size pt')}
                className="h-8 w-20"
              />
            </label>
          </div>
        </div>
      ) : null}

      {tab === 'effects' ? (
        <div className="flex flex-wrap gap-1">
          {EFFECTS_SETS.map((set) =>
            galleryButton(
              set.id,
              design.effects === set.id,
              () => patch({ effects: set.id }),
              <span className="block rounded border bg-white p-3">
                <span
                  className="text-lg font-semibold"
                  style={{ color: design.colours.accent1, textShadow: set.headingShadow }}
                >
                  {set.name}
                </span>
              </span>,
            ),
          )}
        </div>
      ) : null}

      {tab === 'styles' ? (
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
          {STYLE_SETS.map((set) =>
            galleryButton(
              set.id,
              design.styleSet === set.id,
              () => patch({ styleSet: set.id }),
              <span
                className="block rounded border bg-white p-2"
                style={{ background: design.colours.background }}
              >
                <span
                  className="block"
                  style={{
                    color: design.colours.accent1,
                    fontFamily: design.fonts.heading,
                    fontSize: `${16 * set.headingScale}px`,
                    fontWeight: set.headingWeight,
                    textAlign: set.titleAlign,
                    textTransform: set.headingCaps ? 'uppercase' : 'none',
                  }}
                >
                  {set.name}
                </span>
                <span
                  className="block text-xs"
                  style={{ color: design.colours.text, fontFamily: design.fonts.body }}
                >
                  Heading and body preview
                </span>
              </span>,
            ),
          )}
        </div>
      ) : null}

      {tab === 'spacing' ? (
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {SPACING_SETS.map((set) =>
            galleryButton(
              set.id,
              design.spacing === set.id,
              () => apply(applySpacingSet(design, set)),
              <span
                className="block rounded border bg-white p-2 text-xs"
                style={{ color: design.colours.text }}
              >
                <span
                  className="mb-1 block font-semibold"
                  style={{ color: design.colours.accent1 }}
                >
                  {set.name}
                </span>
                <span
                  className="block"
                  style={{ lineHeight: set.lineSpacing, marginBottom: `${set.spaceAfterPt}pt` }}
                >
                  First paragraph of the preview.
                </span>
                <span className="block" style={{ lineHeight: set.lineSpacing }}>
                  Second paragraph follows.
                </span>
              </span>,
            ),
          )}
        </div>
      ) : null}

      {tab === 'watermark' ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1">
            {WATERMARK_GALLERY.map((entry) => (
              <Button
                key={entry.id}
                size="sm"
                variant={
                  design.watermark.kind === 'text' && design.watermark.text === entry.text
                    ? 'default'
                    : 'outline'
                }
                className="h-8 text-xs"
                onClick={() =>
                  patch({ watermark: { ...design.watermark, kind: 'text', text: entry.text } })
                }
              >
                {entry.name}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => patch({ watermark: { ...design.watermark, kind: 'none' } })}
            >
              {t('document.designWatermarkRemove', 'Remove watermark')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className={labelClass} htmlFor="design-watermark-text">
              {t('document.designWatermarkText', 'Text')}
              <Input
                id="design-watermark-text"
                className="h-8 w-40 text-sm"
                value={design.watermark.text}
                onChange={(event) =>
                  patch({
                    watermark: { ...design.watermark, kind: 'text', text: event.target.value },
                  })
                }
              />
            </label>
            <label className={labelClass}>
              {t('document.designWatermarkFont', 'Font')}
              <select
                className={selectClass}
                value={design.watermark.fontFamily}
                onChange={(event) =>
                  patch({ watermark: { ...design.watermark, fontFamily: event.target.value } })
                }
              >
                {FONT_FAMILIES.map((family) => (
                  <option key={family.name} value={family.name}>
                    {family.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass} htmlFor="design-number-2">
              {t('document.designWatermarkSize', 'Size pt')}
              <NumericInput
                id="design-number-2"
                value={design.watermark.sizePt}
                min={8}
                max={288}
                step={2}
                onChange={(value) => patch({ watermark: { ...design.watermark, sizePt: value } })}
                aria-label={t('document.designWatermarkSize', 'Size pt')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass}>
              {t('document.designWatermarkLayout', 'Layout')}
              <select
                className={selectClass}
                value={design.watermark.layout}
                onChange={(event) =>
                  patch({
                    watermark: {
                      ...design.watermark,
                      layout: event.target.value as 'diagonal' | 'horizontal',
                    },
                  })
                }
              >
                <option value="diagonal">{t('document.designDiagonal', 'Diagonal')}</option>
                <option value="horizontal">{t('document.designHorizontal', 'Horizontal')}</option>
              </select>
            </label>
            <label className={labelClass} htmlFor="design-number-3">
              {t('document.designOpacity', 'Opacity')}
              <NumericInput
                id="design-number-3"
                value={Math.round(design.watermark.opacity * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(value) =>
                  patch({ watermark: { ...design.watermark, opacity: value / 100 } })
                }
                aria-label={t('document.designOpacity', 'Opacity')}
                className="h-8 w-20"
              />
            </label>
            <HexColorPicker
              color={design.watermark.colour}
              onChange={(value) => patch({ watermark: { ...design.watermark, colour: value } })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => watermarkFileRef.current?.click()}
            >
              {t('document.designWatermarkPicture', 'Picture watermark…')}
            </Button>
            <input
              ref={watermarkFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label={t('document.designWatermarkPicture', 'Picture watermark…')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void readFileAsDataUrl(file).then((picture) =>
                    patch({ watermark: { ...design.watermark, kind: 'picture', picture } }),
                  );
                }
                event.target.value = '';
              }}
            />
            <label className={labelClass} htmlFor="design-number-4">
              {t('document.designWatermarkScale', 'Scale %')}
              <NumericInput
                id="design-number-4"
                value={Math.round(design.watermark.scale * 100)}
                min={10}
                max={100}
                step={5}
                unit="%"
                onChange={(value) =>
                  patch({ watermark: { ...design.watermark, scale: value / 100 } })
                }
                aria-label={t('document.designWatermarkScale', 'Scale %')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass}>
              <input
                type="checkbox"
                checked={design.watermark.washout}
                onChange={(event) =>
                  patch({ watermark: { ...design.watermark, washout: event.target.checked } })
                }
              />
              {t('document.designWashout', 'Washout')}
            </label>
          </div>
        </div>
      ) : null}

      {tab === 'background' ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className={labelClass}>
              {t('document.designPageColour', 'Page colour')}
              <select
                className={selectClass}
                value={design.pageBackground.kind}
                onChange={(event) =>
                  patch({
                    pageBackground: {
                      ...design.pageBackground,
                      kind: event.target.value as DocumentDesign['pageBackground']['kind'],
                    },
                  })
                }
              >
                {(['none', 'fill', 'gradient', 'texture', 'pattern', 'picture'] as const).map(
                  (kind) => (
                    <option key={kind} value={kind}>
                      {t(`document.designBackgroundKind.${kind}`, kind)}
                    </option>
                  ),
                )}
              </select>
            </label>
            {(design.pageBackground.kind === 'pattern' ||
              design.pageBackground.kind === 'texture') && (
              <label className={labelClass}>
                {t('document.designPattern', 'Pattern')}
                <select
                  className={selectClass}
                  value={design.pageBackground.pattern}
                  onChange={(event) =>
                    patch({
                      pageBackground: { ...design.pageBackground, pattern: event.target.value },
                    })
                  }
                >
                  {(design.pageBackground.kind === 'pattern'
                    ? BACKGROUND_PATTERNS
                    : BACKGROUND_TEXTURES
                  ).map((pattern) => (
                    <option key={pattern} value={pattern}>
                      {pattern}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {design.pageBackground.kind === 'gradient' && (
              <label className={labelClass} htmlFor="design-number-5">
                {t('document.designAngle', 'Angle°')}
                <NumericInput
                  id="design-number-5"
                  value={design.pageBackground.angle}
                  min={0}
                  max={360}
                  step={15}
                  onChange={(value) =>
                    patch({ pageBackground: { ...design.pageBackground, angle: value } })
                  }
                  aria-label={t('document.designAngle', 'Angle°')}
                  className="h-8 w-20"
                />
              </label>
            )}
            {design.pageBackground.kind === 'picture' && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => backgroundFileRef.current?.click()}
                >
                  {t('document.designBackgroundPicture', 'Picture…')}
                </Button>
                <input
                  ref={backgroundFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label={t('document.designBackgroundPicture', 'Picture…')}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void readFileAsDataUrl(file).then((picture) =>
                        patch({ pageBackground: { ...design.pageBackground, picture } }),
                      );
                    }
                    event.target.value = '';
                  }}
                />
              </>
            )}
            <label className={labelClass}>
              <input
                type="checkbox"
                checked={design.printBackground}
                onChange={(event) => patch({ printBackground: event.target.checked })}
              />
              {t('document.designPrintBackground', 'Show in print / export')}
            </label>
          </div>
          <div className="flex flex-wrap gap-4">
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                {t('document.designColourA', 'Colour')}
              </div>
              <HexColorPicker
                color={design.pageBackground.colour}
                onChange={(value) =>
                  patch({ pageBackground: { ...design.pageBackground, colour: value } })
                }
              />
            </div>
            <div>
              <div className="mb-1 text-xs text-muted-foreground">
                {t('document.designColourB', 'Second colour')}
              </div>
              <HexColorPicker
                color={design.pageBackground.colour2}
                onChange={(value) =>
                  patch({ pageBackground: { ...design.pageBackground, colour2: value } })
                }
              />
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'borders' ? (
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid gap-2">
            <label className={labelClass}>
              {t('document.designBorderStyle', 'Style')}
              <select
                className={selectClass}
                value={design.pageBorder.style}
                onChange={(event) =>
                  patch({
                    pageBorder: {
                      ...design.pageBorder,
                      style: event.target.value as DocumentDesign['pageBorder']['style'],
                    },
                  })
                }
              >
                {(['none', 'solid', 'double', 'dashed', 'dotted', 'art'] as const).map((style) => (
                  <option key={style} value={style}>
                    {t(`document.designBorderKind.${style}`, style)}
                  </option>
                ))}
              </select>
            </label>
            {design.pageBorder.style === 'art' && (
              <label className={labelClass}>
                {t('document.designBorderArt', 'Art')}
                <select
                  className={selectClass}
                  value={design.pageBorder.art}
                  onChange={(event) =>
                    patch({
                      pageBorder: {
                        ...design.pageBorder,
                        art: event.target.value as DocumentDesign['pageBorder']['art'],
                      },
                    })
                  }
                >
                  {BORDER_ART.map((art) => (
                    <option key={art} value={art}>
                      {art}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={labelClass} htmlFor="design-number-6">
              {t('document.designBorderWidth', 'Width pt')}
              <NumericInput
                id="design-number-6"
                value={design.pageBorder.widthPt}
                min={0.25}
                max={12}
                step={0.25}
                onChange={(value) =>
                  patch({ pageBorder: { ...design.pageBorder, widthPt: value } })
                }
                aria-label={t('document.designBorderWidth', 'Width pt')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass} htmlFor="design-number-7">
              {t('document.designBorderOffset', 'Offset from edge pt')}
              <NumericInput
                id="design-number-7"
                value={design.pageBorder.offsetPt}
                min={0}
                max={144}
                step={2}
                onChange={(value) =>
                  patch({ pageBorder: { ...design.pageBorder, offsetPt: value } })
                }
                aria-label={t('document.designBorderOffset', 'Offset from edge pt')}
                className="h-8 w-20"
              />
            </label>
            <label className={labelClass}>
              {t('document.designBorderApplyTo', 'Apply to')}
              <select
                className={selectClass}
                value={design.pageBorder.applyTo}
                onChange={(event) =>
                  patch({
                    pageBorder: {
                      ...design.pageBorder,
                      applyTo: event.target.value as DocumentDesign['pageBorder']['applyTo'],
                    },
                  })
                }
              >
                <option value="all">{t('document.designApplyAll', 'Whole document')}</option>
                <option value="first">{t('document.designApplyFirst', 'First page only')}</option>
                <option value="section">{t('document.designApplySection', 'This section')}</option>
              </select>
            </label>
          </div>
          <HexColorPicker
            color={design.pageBorder.colour}
            onChange={(value) => patch({ pageBorder: { ...design.pageBorder, colour: value } })}
          />
        </div>
      ) : null}

      {status ? <div className="mt-2 text-xs text-muted-foreground">{status}</div> : null}
    </div>
  );
}
