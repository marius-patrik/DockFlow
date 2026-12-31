import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import type { DocumentDesign, PageSetup, ThemeColours } from '@dockflow/lib/document-types';
import { XIcon } from 'lucide-animated';
import { HexColorPicker } from 'react-colorful';
import { FONT_FAMILIES } from '../../functions/character-format';
import {
  applyColourSet,
  applyFontPair,
  applySpacingSet,
  BORDER_ART,
  COLOUR_SETS,
  DEFAULT_DESIGN_STORAGE_KEY,
  DEFAULT_DOCUMENT_DESIGN,
  DOCUMENT_THEMES,
  designFromTheme,
  EFFECTS_SETS,
  FONT_PAIRS,
  normalizeDocumentDesign,
  SPACING_SETS,
  STYLE_SETS,
  saveThemeToLibrary,
} from '../../functions/design';
import { HoverAnimatedIcon } from '../pdf/animated-icon';
import type { DesignTab } from './DocumentDesignBar/use-document-design-bar';
import { useDocumentDesignBar } from './DocumentDesignBar/use-document-design-bar';
import { DocumentDesignWatermarkBackground } from './DocumentDesignBar/watermark-background';

export type { DesignTab } from './DocumentDesignBar/use-document-design-bar';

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

export function loadDefaultDesign(): DocumentDesign | null {
  try {
    const raw = readScopedMirror(DEFAULT_DESIGN_STORAGE_KEY);
    return raw ? normalizeDocumentDesign(JSON.parse(raw)) : null;
  } catch (error) {
    ignoreCaughtError(
      'read document default design',
      error,
      'an unreadable saved default design reads as none',
    );
    return null;
  }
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
  const core = useDocumentDesignBar({
    pageSetup,
    initialTab,
    onPageSetup,
    onOpenHeaderFooter,
    onClose,
  });
  const {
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
  } = core;
  return (
    <div className="border-b bg-muted/30 px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <span className="me-2 text-sm font-semibold">{t('document.design', 'Design')}</span>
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
              writeScopedMirror(DEFAULT_DESIGN_STORAGE_KEY, JSON.stringify(design));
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
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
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
                theme.name,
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
                saved.name,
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
                set.name,
              ),
            )}
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div className="grid gap-1">
              {COLOUR_FIELDS.map((field) => (
                <Button
                  variant="secondary"
                  size="default"
                  key={field}
                  type="button"
                  aria-pressed={colourField === field}
                  data-highlight-active={colourField === field || undefined}
                  onClick={() => setColourField(field)}
                  className="flex items-center gap-2 rounded px-2 py-1 text-start text-sm"
                >
                  <span
                    className="size-4 rounded border"
                    style={{ background: design.colours[field] }}
                  />
                  {t(`document.designColour.${field}`, field)}
                  <span className="text-xs text-muted-foreground">{design.colours[field]}</span>
                </Button>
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
                pair.name,
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-4">
            {(['heading', 'body'] as const).map((slot) => (
              <label key={slot} className={labelClass}>
                {t(`document.designFont.${slot}`, slot)}
                <ChoiceSelect
                  className={selectClass}
                  value={design.fonts[slot]}
                  onValueChange={(event) =>
                    patch({
                      themeId: 'custom',
                      fonts: { ...design.fonts, [slot]: event },
                      defaults:
                        slot === 'body'
                          ? { ...design.defaults, fontFamily: event }
                          : design.defaults,
                    })
                  }
                >
                  {FONT_FAMILIES.map((family) => (
                    <option key={family.name} value={family.name}>
                      {family.name}
                    </option>
                  ))}
                </ChoiceSelect>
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
              set.name,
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
              set.name,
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
              set.name,
            ),
          )}
        </div>
      ) : null}

      <DocumentDesignWatermarkBackground {...core} />
      {tab === 'borders' ? (
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid gap-2">
            <label className={labelClass}>
              {t('document.designBorderStyle', 'Style')}
              <ChoiceSelect
                className={selectClass}
                value={design.pageBorder.style}
                onValueChange={(event) =>
                  patch({
                    pageBorder: {
                      ...design.pageBorder,
                      style: event as DocumentDesign['pageBorder']['style'],
                    },
                  })
                }
              >
                {(['none', 'solid', 'double', 'dashed', 'dotted', 'art'] as const).map((style) => (
                  <option key={style} value={style}>
                    {t(`document.designBorderKind.${style}`, style)}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            {design.pageBorder.style === 'art' && (
              <label className={labelClass}>
                {t('document.designBorderArt', 'Art')}
                <ChoiceSelect
                  className={selectClass}
                  value={design.pageBorder.art}
                  onValueChange={(event) =>
                    patch({
                      pageBorder: {
                        ...design.pageBorder,
                        art: event as DocumentDesign['pageBorder']['art'],
                      },
                    })
                  }
                >
                  {BORDER_ART.map((art) => (
                    <option key={art} value={art}>
                      {art}
                    </option>
                  ))}
                </ChoiceSelect>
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
              <ChoiceSelect
                className={selectClass}
                value={design.pageBorder.applyTo}
                onValueChange={(event) =>
                  patch({
                    pageBorder: {
                      ...design.pageBorder,
                      applyTo: event as DocumentDesign['pageBorder']['applyTo'],
                    },
                  })
                }
              >
                <option value="all">{t('document.designApplyAll', 'Whole document')}</option>
                <option value="first">{t('document.designApplyFirst', 'First page only')}</option>
                <option value="section">{t('document.designApplySection', 'This section')}</option>
              </ChoiceSelect>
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
