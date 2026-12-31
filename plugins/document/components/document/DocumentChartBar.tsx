import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput, OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import type { Editor } from '@tiptap/react';
import { XIcon } from 'lucide-animated';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addChartCategory } from '../../functions/add-chart-category';
import { addChartSeries } from '../../functions/add-chart-series';
import { applyChartQuickLayout } from '../../functions/apply-chart-quick-layout';
import { changeChartType } from '../../functions/change-chart-type';
import {
  CHART_CATEGORIES,
  CHART_COLOUR_SCHEMES,
  CHART_QUICK_LAYOUTS,
  CHART_STYLES,
  CHART_TYPES,
  type ChartCategory,
  type DocumentChart,
} from '../../functions/chart';
import { chartSvg } from '../../functions/chart-svg';
import { defaultChart } from '../../functions/default-chart';
import { normalizeChart } from '../../functions/normalize-chart';
import { parseChartDataText } from '../../functions/parse-chart-data-text';
import { removeChartCategory } from '../../functions/remove-chart-category';
import { removeChartSeries } from '../../functions/remove-chart-series';
import { setChartCell } from '../../functions/set-chart-cell';
import { getDocumentHost } from '../document-host/get-document-host';
import { HoverAnimatedIcon } from '../pdf/animated-icon';

/**
 * Transient Insert > Chart bar (SmartArt/insert-bar pattern, no
 * in-panel toolbar): type gallery inserts at the cursor; with a
 * chart selected, the embedded data-sheet grid (categories × series,
 * paste TSV/CSV), chart elements (title/legend/labels/data
 * table/gridlines/trendline/error bars), quick layouts, colours,
 * styles, axis formatting, series formatting, filter show/hide and
 * linked-data refresh. Engine: packages/client/src/lib/document/chart.ts;
 * contract .agents/requirements/document-charts.md.
 */

function selectedChart(editor: Editor): DocumentChart | null {
  if (!editor.isActive('documentChart')) return null;
  return normalizeChart(editor.getAttributes('documentChart').chart);
}

export function DocumentChartBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t } = useTranslation();
  const client = getDocumentHost().useDocumentApi();
  const [category, setCategory] = useState<ChartCategory>('column');
  const [paste, setPaste] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((tick) => tick + 1);
    editor.on('selectionUpdate', bump);
    editor.on('transaction', bump);
    return () => {
      editor.off('selectionUpdate', bump);
      editor.off('transaction', bump);
    };
  }, [editor]);

  const chart = selectedChart(editor);

  const insert = (typeId: string) => {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'documentChart', attrs: { chart: defaultChart(typeId) } } as never)
      .run();
  };

  const replace = (next: DocumentChart) => {
    editor
      .chain()
      .focus()
      .updateAttributes('documentChart', { chart: normalizeChart(next) })
      .run();
  };

  const patch = (partial: Partial<DocumentChart>) => {
    if (chart) replace({ ...chart, ...partial });
  };

  const patchSeries = (seriesIndex: number, partial: Partial<DocumentChart['series'][number]>) => {
    if (!chart) return;
    replace({
      ...chart,
      series: chart.series.map((series, index) =>
        index === seriesIndex ? { ...series, ...partial } : series,
      ),
    });
  };

  const refreshLink = async () => {
    if (!chart) return;
    setBusy(true);
    setError('');
    try {
      const result = await client.document.insert.chartRefreshLink.mutate({ chart });
      replace(normalizeChart(result.chart));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const applyPaste = () => {
    if (!chart) return;
    const parsed = parseChartDataText(paste);
    if (!parsed) {
      setError(
        t(
          'document.chartPasteError',
          'Could not parse that data (expected a header row of series names, then category + values rows).',
        ),
      );
      return;
    }
    setError('');
    replace(normalizeChart({ ...chart, ...parsed, hiddenCategories: [] }));
  };

  const selectField = (
    id: string,
    label: string,
    value: string,
    options: readonly string[],
    onChange: (value: string) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
        id={id}
        className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
        value={value}
        onValueChange={(event) => onChange(event)}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`document.chartOption.${option}`, option)}
          </option>
        ))}
      </ChoiceSelect>
    </label>
  );

  const numberField = (
    id: string,
    label: string,
    value: number,
    onChange: (value: number) => void,
    bounds: { min?: number; max?: number; step?: number } = {},
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        min={bounds.min}
        max={bounds.max}
        step={bounds.step ?? 0.01}
        className="h-7 w-16 text-xs"
        value={value}
        onChange={onChange}
      />
    </label>
  );

  const nullableField = (
    id: string,
    label: string,
    value: number | null,
    onChange: (value: number | null) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <OptionalNumericInput
        id={id}
        step={0.01}
        className="h-7 w-16 text-xs"
        value={value}
        placeholder={t('document.chartAuto', 'Auto')}
        onChange={onChange}
      />
    </label>
  );

  const toggle = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs text-muted-foreground">
      <Checkbox checked={checked} onCheckedChange={(event) => onChange(event)} />
      {label}
    </label>
  );

  return (
    <div className="flex shrink-0 flex-col gap-1 border-b border-border bg-(--shell-background) px-2 py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-medium">{t('document.chart', 'Chart')}</span>
        <label
          htmlFor="document-chart-category"
          className="flex items-center gap-1 text-xs text-muted-foreground"
        >
          {t('document.shapeCategory', 'Category')}
          <ChoiceSelect
            id="document-chart-category"
            className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
            value={category}
            onValueChange={(event) => setCategory(event as ChartCategory)}
          >
            {CHART_CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`document.chartCategoryName.${entry}`, entry)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {CHART_TYPES.filter((entry) => entry.category === category).map((entry) => (
          <Button
            variant="outline"
            size="icon-sm"
            key={entry.id}
            type="button"
            aria-label={entry.id}
            className="flex h-16 w-28 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border border-border p-1 hover:bg-accent"
            onClick={() => insert(entry.id)}
          >
            <img
              alt=""
              className="min-h-0 w-full flex-1"
              src={`data:image/svg+xml;utf8,${encodeURIComponent(chartSvg({ ...defaultChart(entry.id), title: '' }))}`}
            />
            <span className="text-mini text-muted-foreground">{entry.id}</span>
          </Button>
        ))}
      </div>

      {chart ? (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label
              htmlFor="document-chart-type"
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              {t('document.chartType', 'Type')}
              <ChoiceSelect
                id="document-chart-type"
                className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                value={chart.typeId}
                onValueChange={(event) => replace(changeChartType(chart, event))}
              >
                {CHART_TYPES.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.id}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <Input
              aria-label={t('document.chartTitle', 'Chart title')}
              placeholder={t('document.chartTitle', 'Chart title')}
              className="h-7 w-36 text-xs"
              value={chart.title}
              onChange={(event) => patch({ title: event.target.value })}
            />
            {selectField(
              'document-chart-layout',
              t('document.chartQuickLayout', 'Quick layout'),
              'layout-1',
              CHART_QUICK_LAYOUTS,
              (value) => replace(applyChartQuickLayout(chart, value)),
            )}
            {selectField(
              'document-chart-colours',
              t('document.smartArtColours', 'Colours'),
              chart.colourSchemeId,
              CHART_COLOUR_SCHEMES.map((entry) => entry.id),
              (value) => patch({ colourSchemeId: value }),
            )}
            {selectField(
              'document-chart-style',
              t('document.shapeStyle', 'Style'),
              chart.styleId,
              CHART_STYLES,
              (value) => patch({ styleId: value as DocumentChart['styleId'] }),
            )}
            {selectField(
              'document-chart-legend',
              t('document.chartLegend', 'Legend'),
              chart.legend,
              ['none', 'bottom', 'top', 'right', 'left'],
              (value) => patch({ legend: value as DocumentChart['legend'] }),
            )}
            {selectField(
              'document-chart-labels',
              t('document.chartDataLabels', 'Data labels'),
              chart.dataLabels,
              ['none', 'value', 'percent', 'category'],
              (value) => patch({ dataLabels: value as DocumentChart['dataLabels'] }),
            )}
            {selectField(
              'document-chart-trendline',
              t('document.chartTrendline', 'Trendline'),
              chart.trendline,
              ['none', 'linear', 'moving-average'],
              (value) => patch({ trendline: value as DocumentChart['trendline'] }),
            )}
            {toggle(t('document.chartDataTable', 'Data table'), chart.dataTable, (value) =>
              patch({ dataTable: value }),
            )}
            {toggle(t('document.chartGridlines', 'Gridlines'), chart.gridlines, (value) =>
              patch({ gridlines: value }),
            )}
            {numberField(
              'document-chart-error-bars',
              t('document.chartErrorBars', 'Error bars %'),
              chart.errorBarsPercent,
              (value) => patch({ errorBarsPercent: value }),
              { min: 0, max: 100, step: 1 },
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Input
              aria-label={t('document.chartAxisTitleX', 'Horizontal axis title')}
              placeholder={t('document.chartAxisTitleX', 'Horizontal axis title')}
              className="h-7 w-36 text-xs"
              value={chart.axisTitleX}
              onChange={(event) => patch({ axisTitleX: event.target.value })}
            />
            <Input
              aria-label={t('document.chartAxisTitleY', 'Vertical axis title')}
              placeholder={t('document.chartAxisTitleY', 'Vertical axis title')}
              className="h-7 w-36 text-xs"
              value={chart.axisTitleY}
              onChange={(event) => patch({ axisTitleY: event.target.value })}
            />
            {nullableField(
              'document-chart-min',
              t('document.chartAxisMin', 'Axis min'),
              chart.valueMin,
              (value) => patch({ valueMin: value }),
            )}
            {nullableField(
              'document-chart-max',
              t('document.chartAxisMax', 'Axis max'),
              chart.valueMax,
              (value) => patch({ valueMax: value }),
            )}
            {nullableField(
              'document-chart-unit',
              t('document.chartMajorUnit', 'Major unit'),
              chart.majorUnit,
              (value) => patch({ majorUnit: value }),
            )}
            {selectField(
              'document-chart-number-format',
              t('document.chartNumberFormat', 'Number format'),
              chart.numberFormat,
              ['general', '0', '0.0', '0%', 'currency'],
              (value) => patch({ numberFormat: value as DocumentChart['numberFormat'] }),
            )}
            {numberField(
              'document-chart-gap',
              t('document.chartGapWidth', 'Gap width %'),
              chart.gapWidthPercent,
              (value) => patch({ gapWidthPercent: value }),
              { min: 0, max: 500, step: 1 },
            )}
            {numberField(
              'document-chart-overlap',
              t('document.chartOverlap', 'Overlap %'),
              chart.overlapPercent,
              (value) => patch({ overlapPercent: value }),
              { min: -100, max: 100, step: 1 },
            )}
            {numberField(
              'document-chart-width',
              t('document.pictureWidth', 'Width (cm)'),
              chart.widthCm,
              (value) => patch({ widthCm: value }),
              { min: 4, max: 40, step: 0.1 },
            )}
            {numberField(
              'document-chart-height',
              t('document.pictureHeight', 'Height (cm)'),
              chart.heightCm,
              (value) => patch({ heightCm: value }),
              { min: 3, max: 30, step: 0.1 },
            )}
            <Input
              aria-label={t('document.pictureAltText', 'Alt text')}
              placeholder={t('document.pictureAltText', 'Alt text')}
              className="h-7 w-32 text-xs"
              value={chart.altText}
              onChange={(event) => patch({ altText: event.target.value })}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => editor.chain().focus().deleteSelection().run()}
            >
              {t('document.chartDelete', 'Delete chart')}
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="border-collapse text-xs">
              <thead>
                <tr>
                  <th className="p-0.5 text-start font-normal text-muted-foreground">
                    {t('document.chartData', 'Data')}
                  </th>
                  {chart.series.map((series, seriesIndex) => (
                    <th key={series.id} className="p-0.5">
                      <div className="flex items-center gap-1">
                        <Input
                          aria-label={`${t('document.chartSeries', 'Series')} ${seriesIndex + 1}`}
                          className="h-7 w-24 text-xs"
                          value={series.name}
                          onChange={(event) =>
                            patchSeries(seriesIndex, { name: event.target.value })
                          }
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-1 text-xs"
                          aria-label={t('document.chartRemoveSeries', 'Remove series')}
                          onClick={() => replace(removeChartSeries(chart, seriesIndex))}
                        >
                          ×
                        </Button>
                      </div>
                    </th>
                  ))}
                  <th className="p-0.5" />
                </tr>
              </thead>
              <tbody>
                {withContentKeys(chart.categories, (categoryName) => categoryName).map(
                  ({ key, item: categoryName }, categoryIndex) => (
                    <tr key={key}>
                      <td className="p-0.5">
                        <div className="flex items-center gap-1">
                          <Checkbox
                            aria-label={`${t('document.chartShowCategory', 'Show category')} ${categoryName}`}
                            checked={!chart.hiddenCategories[categoryIndex]}
                            onCheckedChange={(event) =>
                              patch({
                                hiddenCategories: chart.hiddenCategories.map((hidden, index) =>
                                  index === categoryIndex ? !event : hidden,
                                ),
                              })
                            }
                          />
                          <Input
                            aria-label={`${t('document.chartCategory', 'Category')} ${categoryIndex + 1}`}
                            className="h-7 w-24 text-xs"
                            value={categoryName}
                            onChange={(event) =>
                              patch({
                                categories: chart.categories.map((entry, index) =>
                                  index === categoryIndex ? event.target.value : entry,
                                ),
                              })
                            }
                          />
                        </div>
                      </td>
                      {chart.series.map((series, seriesIndex) => (
                        <td key={series.id} className="p-0.5">
                          <NumericInput
                            id={`document-chart-cell-${seriesIndex}-${categoryIndex}`}
                            aria-label={`${series.name} ${categoryName}`}
                            step={0.01}
                            className="h-7 w-20 text-xs"
                            value={series.values[categoryIndex] ?? 0}
                            onChange={(value) =>
                              replace(setChartCell(chart, seriesIndex, categoryIndex, value))
                            }
                          />
                        </td>
                      ))}
                      <td className="p-0.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-1 text-xs"
                          aria-label={t('document.chartRemoveCategory', 'Remove category')}
                          onClick={() => replace(removeChartCategory(chart, categoryIndex))}
                        >
                          ×
                        </Button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => replace(addChartCategory(chart))}
            >
              {t('document.chartAddCategory', 'Add category')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => replace(addChartSeries(chart))}
            >
              {t('document.chartAddSeries', 'Add series')}
            </Button>
            {chart.series.map((series, seriesIndex) => (
              <span
                key={series.id}
                className="flex items-center gap-1 text-xs text-muted-foreground"
              >
                {series.name}
                {toggle(t('document.chartShow', 'Show'), !series.hidden, (value) =>
                  patchSeries(seriesIndex, { hidden: !value }),
                )}
                {selectField(
                  `document-chart-series-kind-${seriesIndex}`,
                  t('document.chartSeriesKind', 'Kind'),
                  series.kind,
                  ['column', 'line'],
                  (value) => patchSeries(seriesIndex, { kind: value as 'column' | 'line' }),
                )}
                {selectField(
                  `document-chart-series-axis-${seriesIndex}`,
                  t('document.chartSeriesAxis', 'Axis'),
                  series.axis,
                  ['primary', 'secondary'],
                  (value) => patchSeries(seriesIndex, { axis: value as 'primary' | 'secondary' }),
                )}
                {toggle(t('document.chartSmoothing', 'Smooth'), series.smoothing, (value) =>
                  patchSeries(seriesIndex, { smoothing: value }),
                )}
                {numberField(
                  `document-chart-series-explosion-${seriesIndex}`,
                  t('document.chartExplosion', 'Explosion %'),
                  series.explosion,
                  (value) => patchSeries(seriesIndex, { explosion: value }),
                  { min: 0, max: 100, step: 1 },
                )}
                <ChoiceSelect
                  aria-label={`${series.name} ${t('document.chartSeriesColour', 'fill colour')}`}
                  className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
                  value={series.colour}
                  onValueChange={(event) => patchSeries(seriesIndex, { colour: event })}
                >
                  <option value="">{t('document.chartAuto', 'Auto')}</option>
                  {(
                    CHART_COLOUR_SCHEMES.find((scheme) => scheme.id === chart.colourSchemeId)
                      ?.colours ?? []
                  ).map((colour) => (
                    <option key={colour} value={colour}>
                      {colour}
                    </option>
                  ))}
                </ChoiceSelect>
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Textarea
              aria-label={t('document.chartPasteData', 'Paste data (TSV/CSV)')}
              placeholder={t('document.chartPasteData', 'Paste data (TSV/CSV)')}
              className="h-14 w-64 rounded-md border border-border bg-transparent px-2 py-1 text-xs"
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
            />
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={applyPaste}>
              {t('document.chartApplyData', 'Replace data')}
            </Button>
            <Input
              aria-label={t(
                'document.chartLinkSource',
                'Linked data file (workspace CSV/TSV/JSON)',
              )}
              placeholder={t(
                'document.chartLinkSource',
                'Linked data file (workspace CSV/TSV/JSON)',
              )}
              className="h-7 w-64 text-xs"
              value={chart.linkSource}
              onChange={(event) => patch({ linkSource: event.target.value })}
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              disabled={busy || !chart.linkSource}
              onClick={() => void refreshLink()}
            >
              {t('document.chartRefreshLink', 'Refresh link')}
            </Button>
            {error ? <span className="text-xs text-destructive">{error}</span> : null}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t(
            'document.chartSelectHint',
            'Insert a chart, or select one in the document to edit its data and formatting.',
          )}
        </p>
      )}
    </div>
  );
}
