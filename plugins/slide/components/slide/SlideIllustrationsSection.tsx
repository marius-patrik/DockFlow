import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { makeGalleryShape } from '@dockflow/plugin-slide/functions/make-gallery-shape';
import { searchShapeGallery } from '@dockflow/plugin-slide/functions/search-shape-gallery';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  actionVerdict,
  CHART_TYPES,
  chartToGrid,
  chartTypeInfo,
  deckBookmarks,
  deckSections,
  gridToChart,
  ICON_CATEGORIES,
  type IconCategory,
  iconSvgDataUrl,
  makeGalleryChartShape,
  makeIconShape,
  makeSmartArtShape,
  makeZoomShape,
  normaliseLink,
  SMARTART_LAYOUTS,
  searchIcons,
} from '../../functions/slide-illustrations';
import type { Slide, SlideDeck, SlideShape } from '../../functions/slide-model';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideIllustrationsSectionProps {
  deck: SlideDeck;
  slide: Slide;
  selected: SlideShape | null;
  onInsertShape: (shape: SlideShape) => void;
  onShape: (id: string, patch: Partial<SlideShape>) => void;
  onSlide: (patch: Partial<Slide>) => void;
  onDeck: (patch: Partial<SlideDeck>) => void;
}

/** Illustrations + Links (slice 12, §3.2/§3.3). */
export function SlideIllustrationsSection(props: SlideIllustrationsSectionProps) {
  const { t } = useTranslation();
  const { deck, slide, selected } = props;
  const [shapeQuery, setShapeQuery] = useState('');
  const [iconQuery, setIconQuery] = useState('');
  const [iconCategory, setIconCategory] = useState<IconCategory | 'all'>('all');
  const [iconColor, setIconColor] = useState(deck.theme.accent);
  const [smartArtCategory, setSmartArtCategory] = useState('all');
  const [showName, setShowName] = useState('');
  const shape = (patch: Partial<SlideShape>) => {
    if (selected) props.onShape(selected.id, patch);
  };
  const linkVerdict = selected ? normaliseLink(selected.linkKind, selected.linkTarget) : null;

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">
        {t('slide.illustrations', { defaultValue: 'Illustrations & Links' })}
      </h3>

      <h4 className="mt-1 font-medium">{t('slide.shapesGallery', { defaultValue: 'Shapes' })}</h4>
      <Input
        className={inputClass}
        placeholder={t('slide.searchShapes', { defaultValue: 'Search shapes…' })}
        aria-label={t('slide.searchShapes', { defaultValue: 'Search shapes…' })}
        value={shapeQuery}
        onChange={(e) => setShapeQuery(e.target.value)}
      />
      <div className="flex flex-wrap gap-1">
        {searchShapeGallery(shapeQuery)
          .slice(0, 24)
          .map((gallery) => (
            <Button
              variant="outline"
              size="sm"
              key={gallery.preset}
              type="button"
              className={buttonClass}
              onClick={() => props.onInsertShape(makeGalleryShape(gallery.preset, deck.theme))}
            >
              {gallery.label}
            </Button>
          ))}
      </div>

      <h4 className="mt-1 font-medium">{t('slide.iconsLibrary', { defaultValue: 'Icons' })}</h4>
      <div className="grid grid-cols-2 gap-2">
        <Input
          className={inputClass}
          placeholder={t('slide.searchIcons', { defaultValue: 'Search icons…' })}
          aria-label={t('slide.searchIcons', { defaultValue: 'Search icons…' })}
          value={iconQuery}
          onChange={(e) => setIconQuery(e.target.value)}
        />
        <ChoiceSelect
          aria-label={t('a11y.iconCategory')}
          className={inputClass}
          value={iconCategory}
          onValueChange={(e) => setIconCategory(e as IconCategory | 'all')}
        >
          <option value="all">
            {t('slide.allCategories', { defaultValue: 'All categories' })}
          </option>
          {ICON_CATEGORIES.map((category) => (
            <option key={category.id} value={category.id}>
              {category.label}
            </option>
          ))}
        </ChoiceSelect>
      </div>
      <ColorPicker
        value={selected?.kind === 'icon' ? selected.iconColor : iconColor}
        onChange={(color) => {
          setIconColor(color);
          if (selected?.kind === 'icon') shape({ iconColor: color });
        }}
      />
      <div className="flex flex-wrap gap-1">
        {searchIcons(iconQuery, iconCategory).map((icon) => (
          <Button
            variant="ghost"
            size="icon-sm"
            key={icon.id}
            type="button"
            className="rounded-md border p-1.5 hover:bg-accent"
            aria-label={icon.title}
            onClick={() => {
              const made = makeIconShape(icon.id, deck, iconColor);
              if (made) props.onInsertShape(made);
            }}
          >
            <img src={iconSvgDataUrl(icon.id, iconColor)} alt={icon.title} className="h-6 w-6" />
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('slide.models3dStatus', {
          defaultValue: '3D Models (device/online) is §17 — status only here.',
        })}
      </p>

      <h4 className="mt-1 font-medium">SmartArt</h4>
      <ChoiceSelect
        aria-label={t('a11y.smartArtCategory')}
        className={inputClass}
        value={smartArtCategory}
        onValueChange={(e) => setSmartArtCategory(e)}
      >
        <option value="all">{t('slide.allCategories', { defaultValue: 'All categories' })}</option>
        {[...new Set(SMARTART_LAYOUTS.map((l) => l.category))].map((category) => (
          <option key={category} value={category}>
            {category}
          </option>
        ))}
      </ChoiceSelect>
      <div className="flex flex-wrap gap-1">
        {SMARTART_LAYOUTS.filter(
          (layout) => smartArtCategory === 'all' || layout.category === smartArtCategory,
        ).map((layout) => (
          <Button
            variant="outline"
            size="sm"
            key={layout.id}
            type="button"
            className={buttonClass}
            onClick={() => {
              const made = makeSmartArtShape(layout.id, deck);
              if (made) props.onInsertShape(made);
            }}
          >
            {layout.title}
          </Button>
        ))}
      </div>
      {selected?.kind === 'smartart' && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            {t('slide.smartArtItems', { defaultValue: 'SmartArt items (one per line)' })}
          </span>
          <Textarea
            key={selected.id}
            className={`${inputClass} min-h-24`}
            defaultValue={selected.smartArtItems.join('\n')}
            onBlur={(e) =>
              shape({
                ...(() => {
                  const items = e.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean);
                  return { smartArtItems: items, smartArtItemLevels: items.map(() => 0) };
                })(),
              })
            }
          />
        </label>
      )}

      <h4 className="mt-1 font-medium">{t('slide.chartGallery', { defaultValue: 'Chart' })}</h4>
      <div className="flex flex-wrap gap-1">
        {CHART_TYPES.map((chart) => (
          <Button
            variant="outline"
            size="sm"
            key={chart.id}
            type="button"
            className={buttonClass}
            onClick={() => props.onInsertShape(makeGalleryChartShape(chart.id, deck))}
          >
            {chart.title}
            {chart.renders ? '' : ' *'}
          </Button>
        ))}
      </div>
      {selected?.kind === 'chart' && selected.chart && (
        <>
          <p className="text-xs text-muted-foreground">
            {chartTypeInfo(selected.chart.chartType).note}
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {t('slide.chartData', {
                defaultValue: 'Chart data (tab-separated grid, first row = series)',
              })}
            </span>
            <Textarea
              key={`${selected.id}-${selected.chart.chartType}`}
              className={`${inputClass} min-h-28 font-mono text-xs`}
              defaultValue={chartToGrid(selected.chart)
                .map((row) => row.join('\t'))
                .join('\n')}
              onBlur={(e) => {
                const grid = e.target.value.split('\n').map((row) => row.split('\t'));
                if (selected.chart) shape({ chart: gridToChart(grid, selected.chart) });
              }}
            />
          </label>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => {
                if (!selected.chart) return;
                const grid = chartToGrid(selected.chart);
                grid.push([`Item ${grid.length}`, ...selected.chart.series.map(() => '0')]);
                shape({ chart: gridToChart(grid, selected.chart) });
              }}
            >
              {t('slide.addCategory', { defaultValue: 'Add category' })}
            </Button>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className={buttonClass}
              onClick={() => {
                if (!selected.chart) return;
                const grid = chartToGrid(selected.chart).map((row, i) => [
                  ...row,
                  i === 0 ? `Series ${row.length}` : '0',
                ]);
                shape({ chart: gridToChart(grid, selected.chart) });
              }}
            >
              {t('slide.addSeries', { defaultValue: 'Add series' })}
            </Button>
          </div>
        </>
      )}

      <h4 className="mt-1 font-medium">{t('slide.links', { defaultValue: 'Links' })}</h4>
      {selected ? (
        <>
          <ChoiceSelect
            aria-label={t('a11y.linkKind')}
            className={inputClass}
            value={selected.linkKind}
            onValueChange={(e) => shape({ linkKind: e as SlideShape['linkKind'] })}
          >
            <option value="none">{t('slide.noLink', { defaultValue: 'No link' })}</option>
            <option value="web">{t('slide.linkWeb', { defaultValue: 'Web page' })}</option>
            <option value="email">{t('slide.linkEmail', { defaultValue: 'Email address' })}</option>
            <option value="slide">
              {t('slide.linkSlide', { defaultValue: 'Place in this document' })}
            </option>
            <option value="file">{t('slide.linkFile', { defaultValue: 'Existing file' })}</option>
            <option value="newDocument">
              {t('slide.linkNewDoc', { defaultValue: 'Create new document' })}
            </option>
            <option value="bookmark">
              {t('slide.linkBookmark', { defaultValue: 'Bookmark' })}
            </option>
            <option value="customShow">
              {t('slide.linkCustomShow', { defaultValue: 'Custom show' })}
            </option>
            <option value="zoomSlide">Slide Zoom</option>
            <option value="zoomSection">Section Zoom</option>
            <option value="zoomSummary">Summary Zoom</option>
          </ChoiceSelect>
          {(selected.linkKind === 'slide' || selected.linkKind === 'zoomSlide') && (
            <ChoiceSelect
              aria-label={t('a11y.linkTarget')}
              className={inputClass}
              value={selected.linkTarget}
              onValueChange={(e) => shape({ linkTarget: e })}
            >
              <option value="">{t('slide.chooseSlide', { defaultValue: 'Choose slide…' })}</option>
              {deck.slides.map((entry, i) => (
                <option key={entry.id} value={entry.id}>
                  {i + 1}.{' '}
                  {entry.shapes.find((s) => s.role === 'title')?.text || entry.bookmark || 'Slide'}
                </option>
              ))}
            </ChoiceSelect>
          )}
          {selected.linkKind === 'bookmark' && (
            <ChoiceSelect
              aria-label={t('a11y.linkTarget')}
              className={inputClass}
              value={selected.linkTarget}
              onValueChange={(e) => shape({ linkTarget: e })}
            >
              <option value="">
                {t('slide.chooseBookmark', { defaultValue: 'Choose bookmark…' })}
              </option>
              {deckBookmarks(deck).map((entry) => (
                <option key={entry.name} value={entry.name}>
                  {entry.name} (slide {entry.slideIndex + 1})
                </option>
              ))}
            </ChoiceSelect>
          )}
          {selected.linkKind === 'customShow' && (
            <ChoiceSelect
              aria-label={t('a11y.linkTarget')}
              className={inputClass}
              value={selected.linkTarget}
              onValueChange={(e) => shape({ linkTarget: e })}
            >
              <option value="">
                {t('slide.chooseShow', { defaultValue: 'Choose custom show…' })}
              </option>
              {deck.customShows.map((show) => (
                <option key={show.name} value={show.name}>
                  {show.name}
                </option>
              ))}
            </ChoiceSelect>
          )}
          {selected.linkKind === 'zoomSection' && (
            <ChoiceSelect
              aria-label={t('slide.chooseShow')}
              className={inputClass}
              value={selected.linkTarget}
              onValueChange={(e) => shape({ linkTarget: e })}
            >
              <option value="">
                {t('slide.chooseSection', { defaultValue: 'Choose section…' })}
              </option>
              {deckSections(deck).map((section) => (
                <option key={section} value={section}>
                  {section}
                </option>
              ))}
            </ChoiceSelect>
          )}
          {![
            'none',
            'slide',
            'zoomSlide',
            'bookmark',
            'customShow',
            'zoomSection',
            'zoomSummary',
          ].includes(selected.linkKind) && (
            <Input
              className={inputClass}
              placeholder={t('slide.linkTarget', { defaultValue: 'Address / path / name' })}
              aria-label={t('slide.linkTarget', { defaultValue: 'Address / path / name' })}
              value={selected.linkTarget}
              onChange={(e) => shape({ linkTarget: e.target.value })}
            />
          )}
          {selected.linkKind !== 'none' && linkVerdict && (
            <p className="text-xs text-muted-foreground">
              {linkVerdict.ok
                ? linkVerdict.href ||
                  t('slide.linkReady', { defaultValue: 'Link ready — Ctrl+click follows.' })
                : linkVerdict.reason}
              {linkVerdict.ok && linkVerdict.reason ? ` ${linkVerdict.reason}` : ''}
            </p>
          )}
          <Input
            className={inputClass}
            placeholder={t('slide.screenTip', { defaultValue: 'ScreenTip text' })}
            aria-label={t('slide.screenTip', { defaultValue: 'ScreenTip text' })}
            value={selected.screenTip}
            onChange={(e) => shape({ screenTip: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <ChoiceSelect
              aria-label={t('a11y.actionTrigger')}
              className={inputClass}
              value={selected.actionOn}
              onValueChange={(e) => shape({ actionOn: e as SlideShape['actionOn'] })}
            >
              <option value="none">{t('slide.actionNone', { defaultValue: 'No action' })}</option>
              <option value="click">
                {t('slide.actionClick', { defaultValue: 'Mouse click' })}
              </option>
              <option value="hover">
                {t('slide.actionHover', { defaultValue: 'Mouse over' })}
              </option>
            </ChoiceSelect>
            <ChoiceSelect
              aria-label={t('a11y.actionKind')}
              className={inputClass}
              value={selected.actionKind}
              onValueChange={(e) => shape({ actionKind: e as SlideShape['actionKind'] })}
            >
              <option value="none">—</option>
              <option value="hyperlink">
                {t('slide.actionHyperlink', { defaultValue: 'Hyperlink' })}
              </option>
              <option value="runProgram">
                {t('slide.actionRunProgram', { defaultValue: 'Run program' })}
              </option>
              <option value="runMacro">
                {t('slide.actionRunMacro', { defaultValue: 'Run macro' })}
              </option>
              <option value="playSound">
                {t('slide.actionPlaySound', { defaultValue: 'Play sound' })}
              </option>
              <option value="oleAction">
                {t('slide.actionOle', { defaultValue: 'OLE action' })}
              </option>
            </ChoiceSelect>
          </div>
          {selected.actionKind !== 'none' && selected.actionKind !== 'hyperlink' && (
            <Input
              className={inputClass}
              placeholder={t('slide.actionTarget', { defaultValue: 'Program / macro / sound' })}
              aria-label={t('slide.actionTarget', { defaultValue: 'Program / macro / sound' })}
              value={selected.actionTarget}
              onChange={(e) => shape({ actionTarget: e.target.value })}
            />
          )}
          {selected.actionKind !== 'none' && (
            <p className="text-xs text-muted-foreground">{actionVerdict(selected).reason}</p>
          )}
          <Button
            variant="outline"
            size="sm"
            type="button"
            className={buttonClass}
            onClick={() =>
              shape({
                linkKind: 'none',
                linkTarget: '',
                hyperlink: '',
                screenTip: '',
                actionOn: 'none',
                actionKind: 'none',
                actionTarget: '',
              })
            }
          >
            {t('slide.removeLink', { defaultValue: 'Remove link' })}
          </Button>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t('slide.selectForLink', {
            defaultValue: 'Select a shape to add a hyperlink or action.',
          })}
        </p>
      )}

      <div className="flex flex-wrap gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const target = deck.slides[deck.slides.length - 1];
            if (target)
              props.onInsertShape(makeZoomShape('zoomSlide', target.id, 'Slide Zoom', deck));
          }}
        >
          {t('slide.insertSlideZoom', { defaultValue: 'Insert Slide Zoom' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onInsertShape(
              makeZoomShape('zoomSection', deckSections(deck)[0] ?? '', 'Section Zoom', deck),
            )
          }
        >
          {t('slide.insertSectionZoom', { defaultValue: 'Insert Section Zoom' })}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() =>
            props.onInsertShape(makeZoomShape('zoomSummary', '', 'Summary Zoom', deck))
          }
        >
          {t('slide.insertSummaryZoom', { defaultValue: 'Insert Summary Zoom' })}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input
          className={inputClass}
          placeholder={t('slide.slideBookmark', { defaultValue: 'Slide bookmark' })}
          aria-label={t('slide.slideBookmark', { defaultValue: 'Slide bookmark' })}
          value={slide.bookmark}
          onChange={(e) => props.onSlide({ bookmark: e.target.value })}
        />
        <Input
          className={inputClass}
          placeholder={t('slide.slideSection', { defaultValue: 'Slide section' })}
          aria-label={t('slide.slideSection', { defaultValue: 'Slide section' })}
          value={slide.section}
          onChange={(e) => props.onSlide({ section: e.target.value })}
        />
      </div>
      <div className="flex gap-1">
        <Input
          className={inputClass}
          placeholder={t('slide.customShowName', { defaultValue: 'Custom show name' })}
          aria-label={t('slide.customShowName', { defaultValue: 'Custom show name' })}
          value={showName}
          onChange={(e) => setShowName(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={() => {
            const name = showName.trim();
            if (!name) return;
            props.onDeck({
              customShows: [
                ...deck.customShows.filter((show) => show.name !== name),
                { name, slideIds: deck.slides.filter((s) => !s.hidden).map((s) => s.id) },
              ],
            });
            setShowName('');
          }}
        >
          {t('slide.addCustomShow', { defaultValue: 'Add show (visible slides)' })}
        </Button>
      </div>
      {deck.customShows.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {deck.customShows.map((show) => `${show.name} (${show.slideIds.length})`).join(' · ')}
        </p>
      )}
    </section>
  );
}
