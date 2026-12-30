import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { XIcon } from 'lucide-animated';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { OptionalNumericInput } from '@/components/optional-numeric-input';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyPageNumberGallery } from '@/lib/document/apply-page-number-gallery';
import { FOOTER_GALLERY, HEADER_GALLERY, PAGE_NUMBER_GALLERY } from '@/lib/document/header-footer';
import { headerFooterConfig } from '@/lib/document/header-footer-config';
import { removeFooter } from '@/lib/document/remove-footer';
import { removeHeader } from '@/lib/document/remove-header';
import { removePageNumbers } from '@/lib/document/remove-page-numbers';
import { resolveHeaderFooter } from '@/lib/document/resolve-header-footer';
import { withHeaderFooter } from '@/lib/document/with-header-footer';
import type {
  HeaderFooterConfig,
  HeaderFooterZones,
  PageNumberFormat,
  PageSetup,
} from '@/lib/document-types';
import { withContentKeys } from '@/lib/with-content-keys';

/**
 * Transient Insert > Header & Footer bar (insert-bar pattern, no
 * in-panel toolbar): header/footer/page-number galleries, three-zone
 * editors per variant (primary / first page / even page), field-token
 * insert at the cursor (current position), different-first-page /
 * odd-even / link-to-previous toggles, removal, and page-number
 * position/alignment/format/start-at/chapter controls with a live
 * resolved preview. Engine: packages/client/src/lib/document/header-footer.ts;
 * contract .agents/notes/requirements/document-header-footer.md.
 */

export type HeaderFooterTab = 'header' | 'footer' | 'page-number';
type VariantId = 'primary' | 'first' | 'even';
type ZoneId = keyof HeaderFooterZones;

const TOKENS = ['{page}', '{pages}', '{title}', '{author}', '{chapter}', '{date}', '{time}'];
const FORMATS: PageNumberFormat[] = [
  'decimal',
  'roman-lower',
  'roman-upper',
  'letter-lower',
  'letter-upper',
];

export function DocumentHeaderFooterBar({
  pageSetup,
  title,
  initialTab,
  onPageSetup,
  onClose,
}: {
  pageSetup: PageSetup;
  title: string;
  initialTab: HeaderFooterTab;
  onPageSetup: (setup: PageSetup) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<HeaderFooterTab>(initialTab);
  const [variant, setVariant] = useState<VariantId>('primary');
  const [focusedZone, setFocusedZone] = useState<ZoneId>('center');
  const zoneRefs = useRef<Partial<Record<ZoneId, HTMLInputElement | null>>>({});
  const config = headerFooterConfig(pageSetup);

  const apply = (next: HeaderFooterConfig) => onPageSetup(withHeaderFooter(pageSetup, next));

  const zonesFor = (kind: 'header' | 'footer'): HeaderFooterZones =>
    variant === 'primary'
      ? config[kind]
      : variant === 'first'
        ? config.firstPage[kind]
        : config.evenPage[kind];

  const setZones = (kind: 'header' | 'footer', zones: HeaderFooterZones) => {
    if (variant === 'primary') apply({ ...config, [kind]: zones });
    else if (variant === 'first')
      apply({ ...config, firstPage: { ...config.firstPage, [kind]: zones } });
    else apply({ ...config, evenPage: { ...config.evenPage, [kind]: zones } });
  };

  const insertToken = (kind: 'header' | 'footer', token: string) => {
    const zones = zonesFor(kind);
    const input = zoneRefs.current[focusedZone];
    const current = zones[focusedZone];
    const at = input?.selectionStart ?? current.length;
    const next = `${current.slice(0, at)}${token}${current.slice(at)}`;
    setZones(kind, { ...zones, [focusedZone]: next });
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const kind: 'header' | 'footer' = tab === 'footer' ? 'footer' : 'header';
  const gallery = kind === 'header' ? HEADER_GALLERY : FOOTER_GALLERY;
  const zones = zonesFor(kind);
  const preview = [1, 2].map((page) =>
    resolveHeaderFooter(config, { page, totalPages: 2, title, locale: i18n.language }),
  );
  const pageNumber = config.pageNumber;

  const tabButton = (id: HeaderFooterTab, label: string) => (
    <Button
      key={id}
      size="sm"
      variant={tab === id ? 'secondary' : 'ghost'}
      className="h-6 px-2 text-xs"
      aria-pressed={tab === id}
      onClick={() => setTab(id)}
    >
      {label}
    </Button>
  );

  const variantButton = (id: VariantId, label: string, enabled: boolean) =>
    enabled ? (
      <Button
        key={id}
        size="sm"
        variant={variant === id ? 'secondary' : 'ghost'}
        className="h-6 px-2 text-xs"
        aria-pressed={variant === id}
        onClick={() => setVariant(id)}
      >
        {label}
      </Button>
    ) : null;

  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs font-medium">{t('document.hfTitle', 'Header & footer')}</span>
        {tabButton('header', t('document.header', 'Header'))}
        {tabButton('footer', t('document.footer', 'Footer'))}
        {tabButton('page-number', t('document.hfPageNumber', 'Page number'))}
        <span
          className="mx-1 h-4 w-(--menu-separator-height) shrink-0 self-center bg-(--menu-separator-color)"
          aria-hidden
        />
        {variantButton('primary', t('document.hfPrimary', 'Primary'), true)}
        {variantButton('first', t('document.hfFirstPage', 'First page'), config.differentFirstPage)}
        {variantButton('even', t('document.hfEvenPage', 'Even pages'), config.differentOddEven)}
        <span className="flex-1" />
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-1 text-xs"
          aria-label={t('document.close', 'Close')}
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      {tab === 'page-number' ? (
        <>
          <div
            className="flex flex-wrap gap-1"
            role="listbox"
            aria-label={t('document.hfPageNumber', 'Page number')}
          >
            {PAGE_NUMBER_GALLERY.map((entry) => (
              <Button
                variant="outline"
                size="sm"
                key={entry.id}
                type="button"
                role="option"
                aria-selected={
                  pageNumber.enabled &&
                  pageNumber.position === entry.pageNumber.position &&
                  pageNumber.alignment === entry.pageNumber.alignment
                }
                className="cursor-pointer rounded-md border border-border px-2 py-1 text-xs hover:bg-accent/50"
                onClick={() => apply(applyPageNumberGallery(config, entry.id))}
              >
                {t(`document.hfGallery.${entry.id}`, entry.label)}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            {toggle(t('document.hfShowPageNumbers', 'Show page numbers'), pageNumber.enabled, (v) =>
              apply({ ...config, pageNumber: { ...pageNumber, enabled: v } }),
            )}
            <label className="flex flex-col gap-0.5 text-xs">
              <span className="text-muted-foreground">{t('document.hfPosition', 'Position')}</span>
              <select
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={pageNumber.position}
                aria-label={t('document.hfPosition', 'Position')}
                onChange={(event) =>
                  apply({
                    ...config,
                    pageNumber: {
                      ...pageNumber,
                      position: event.target.value as typeof pageNumber.position,
                    },
                  })
                }
              >
                <option value="top">{t('document.hfTop', 'Top of page')}</option>
                <option value="bottom">{t('document.hfBottom', 'Bottom of page')}</option>
                <option value="margin-left">{t('document.hfMarginLeft', 'Left margin')}</option>
                <option value="margin-right">{t('document.hfMarginRight', 'Right margin')}</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-xs">
              <span className="text-muted-foreground">
                {t('document.hfAlignment', 'Alignment')}
              </span>
              <select
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={pageNumber.alignment}
                aria-label={t('document.hfAlignment', 'Alignment')}
                onChange={(event) =>
                  apply({
                    ...config,
                    pageNumber: {
                      ...pageNumber,
                      alignment: event.target.value as typeof pageNumber.alignment,
                    },
                  })
                }
              >
                <option value="left">{t('document.hfLeft', 'Left')}</option>
                <option value="center">{t('document.hfCenter', 'Centre')}</option>
                <option value="right">{t('document.hfRight', 'Right')}</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-xs">
              <span className="text-muted-foreground">{t('document.hfFormat', 'Format')}</span>
              <select
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={pageNumber.format}
                aria-label={t('document.hfFormat', 'Format')}
                onChange={(event) =>
                  apply({
                    ...config,
                    pageNumber: {
                      ...pageNumber,
                      format: event.target.value as PageNumberFormat,
                    },
                  })
                }
              >
                {FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {t(`document.hfFormatName.${format}`, format)}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="document-hf-start-at" className="flex flex-col gap-0.5 text-xs">
              <span className="text-muted-foreground">
                {t('document.hfStartAt', 'Start at (blank = continue)')}
              </span>
              <OptionalNumericInput
                id="document-hf-start-at"
                min={1}
                max={9999}
                step={1}
                className="h-7 w-24 text-xs"
                value={pageNumber.startAt ?? null}
                aria-label={t('document.hfStartAt', 'Start at (blank = continue)')}
                onChange={(startAt) =>
                  apply({
                    ...config,
                    pageNumber: {
                      ...pageNumber,
                      startAt: startAt === null ? null : Math.round(startAt),
                    },
                  })
                }
              />
            </label>
            {toggle(
              t('document.hfChapterNumbering', 'Include chapter number'),
              pageNumber.chapter,
              (v) => apply({ ...config, pageNumber: { ...pageNumber, chapter: v } }),
            )}
            {pageNumber.chapter ? (
              <label className="flex flex-col gap-0.5 text-xs">
                <span className="text-muted-foreground">
                  {t('document.hfChapterSeparator', 'Separator')}
                </span>
                <select
                  className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                  value={pageNumber.chapterSeparator}
                  aria-label={t('document.hfChapterSeparator', 'Separator')}
                  onChange={(event) =>
                    apply({
                      ...config,
                      pageNumber: {
                        ...pageNumber,
                        chapterSeparator: event.target.value as typeof pageNumber.chapterSeparator,
                      },
                    })
                  }
                >
                  {['-', '.', ':', '–'].map((separator) => (
                    <option key={separator} value={separator}>
                      {separator}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => apply(removePageNumbers(config))}
            >
              {t('document.hfRemovePageNumbers', 'Remove page numbers')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div
            className="flex flex-wrap gap-1"
            role="listbox"
            aria-label={
              kind === 'header' ? t('document.header', 'Header') : t('document.footer', 'Footer')
            }
          >
            {gallery.map((entry) => (
              <Button
                variant="outline"
                size="sm"
                key={entry.id}
                type="button"
                role="option"
                aria-selected={JSON.stringify(zones) === JSON.stringify(entry.zones)}
                className="flex w-32 cursor-pointer flex-col gap-0.5 rounded-md border border-border px-2 py-1.5 text-start text-xs hover:bg-accent/50"
                onClick={() => setZones(kind, { ...entry.zones })}
              >
                <span className="font-medium">
                  {t(`document.hfGallery.${kind}-${entry.id}`, entry.label)}
                </span>
                <span className="truncate text-muted-foreground">
                  {[entry.zones.left, entry.zones.center, entry.zones.right]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </span>
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {(['left', 'center', 'right'] as ZoneId[]).map((zone) => (
              <label
                key={zone}
                htmlFor={`hf-${kind}-${zone}`}
                className="flex flex-col gap-0.5 text-xs"
              >
                <span className="text-muted-foreground">
                  {t(
                    `document.hf${zone === 'left' ? 'Left' : zone === 'center' ? 'Center' : 'Right'}`,
                    zone,
                  )}
                </span>
                <Input
                  id={`hf-${kind}-${zone}`}
                  ref={(node) => {
                    zoneRefs.current[zone] = node;
                  }}
                  className="h-7 w-48 text-xs"
                  value={zones[zone]}
                  aria-label={t(
                    `document.hf${zone === 'left' ? 'Left' : zone === 'center' ? 'Center' : 'Right'}`,
                    zone,
                  )}
                  onFocus={() => setFocusedZone(zone)}
                  onChange={(event) => setZones(kind, { ...zones, [zone]: event.target.value })}
                />
              </label>
            ))}
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">
                {t('document.hfInsertField', 'Insert field')}:
              </span>
              {TOKENS.map((token) => (
                <Button
                  key={token}
                  size="sm"
                  variant="ghost"
                  className="h-6 px-1 font-mono text-caption"
                  onClick={() => insertToken(kind, token)}
                >
                  {token}
                </Button>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {toggle(
          t('document.hfDifferentFirst', 'Different first page'),
          config.differentFirstPage,
          (v) => {
            apply({ ...config, differentFirstPage: v });
            if (!v && variant === 'first') setVariant('primary');
          },
        )}
        {toggle(
          t('document.hfDifferentOddEven', 'Different odd & even pages'),
          config.differentOddEven,
          (v) => {
            apply({ ...config, differentOddEven: v });
            if (!v && variant === 'even') setVariant('primary');
          },
        )}
        {toggle(
          t('document.hfLinkPrevious', 'Link to previous section'),
          config.linkToPrevious,
          (v) => apply({ ...config, linkToPrevious: v }),
        )}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(removeHeader(config))}
        >
          {t('document.hfRemoveHeader', 'Remove header')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => apply(removeFooter(config))}
        >
          {t('document.hfRemoveFooter', 'Remove footer')}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {withContentKeys(preview, (resolved) => JSON.stringify(resolved)).map(
          ({ key, item: resolved }, index) => (
            <span key={key} className="rounded-md border border-border px-2 py-1">
              {t('document.hfPreviewPage', 'Page {{page}}', { page: index + 1 })}:{' '}
              {[
                resolved.header.left,
                resolved.header.center,
                resolved.header.right,
                resolved.footer.left,
                resolved.footer.center,
                resolved.footer.right,
                resolved.marginPageNumber,
              ]
                .filter(Boolean)
                .join(' · ') || '—'}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
