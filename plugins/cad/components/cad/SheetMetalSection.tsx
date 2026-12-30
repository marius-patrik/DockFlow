import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { formatPercentPoints } from '@dockflow/lib/number-format/format-percent-points';
import { useMutation, useQuery } from '@tanstack/react-query';
import i18n from 'i18next';
import { useState } from 'react';
import type { CadDesign, CadSheetMetalRule } from '../../functions/cad-types';
import { CAD_FLAT_PATTERN_STROKE_WIDTH_MM } from '../../functions/canvas-stroke-widths';
import type { CadFlatPattern, CadNestingResult } from '../../functions/sheet-metal';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Sheet-metal sidebar section (Fusion parity §7): rule library picker,
 * flat-pattern generation with bend-line preview, extents/area/mass,
 * feasibility warnings, DXF + bend-table downloads, stock nesting.
 * All computation runs server-side (`cad.sheetMetalFlatPattern`).
 */

type FlatPatternResult = CadFlatPattern & { nesting: CadNestingResult | null };

function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function FlatPatternPreview({ pattern }: { pattern: CadFlatPattern }) {
  const xs = pattern.outline.map(([x]) => x);
  const ys = pattern.outline.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = Math.max(maxX - minX, maxY - minY) * 0.05 + 1;
  // SVG y grows downward; flip so north is up like the folded part.
  const points = pattern.outline.map(([x, y]) => `${x},${minY + maxY - y}`).join(' ');
  return (
    <svg
      viewBox={`${minX - pad} ${minY - pad} ${maxX - minX + 2 * pad} ${maxY - minY + 2 * pad}`}
      className="w-full rounded-md bg-muted/50"
      role="img"
      aria-label="Flat pattern preview with bend lines"
    >
      <polygon
        points={points}
        className="fill-primary/10 stroke-primary"
        strokeWidth={CAD_FLAT_PATTERN_STROKE_WIDTH_MM}
      />
      {pattern.bends.map((bend) => (
        <line
          key={`${bend.featureId}-${bend.edge}`}
          x1={bend.line[0][0]}
          y1={minY + maxY - bend.line[0][1]}
          x2={bend.line[1][0]}
          y2={minY + maxY - bend.line[1][1]}
          className={bend.direction === 'up' ? 'stroke-destructive' : 'stroke-chart-2'}
          strokeWidth={CAD_FLAT_PATTERN_STROKE_WIDTH_MM}
          strokeDasharray="2 1"
        />
      ))}
    </svg>
  );
}

export function SheetMetalSection({
  design,
  onApplyRule,
}: {
  design: CadDesign;
  onApplyRule: (rule: CadSheetMetalRule) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const rules = useQuery(trpc.cad.sheetMetalRules.queryOptions());
  const flatPattern = useMutation(trpc.cad.sheetMetalFlatPattern.mutationOptions());
  const [pattern, setPattern] = useState<FlatPatternResult | null>(null);
  const [stockWidth, setStockWidth] = useState(1000);
  const [stockHeight, setStockHeight] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const activeRule = design.sheetMetalRule;

  const generate = async () => {
    try {
      setPattern(await flatPattern.mutateAsync({ document: design, stockWidth, stockHeight }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Flat pattern failed');
    }
  };

  return (
    <div className="mt-3 space-y-2">
      <div className="text-xs font-medium text-muted-foreground">Sheet metal</div>
      <div className="text-xs text-muted-foreground">
        Rule: {activeRule ? `${activeRule.name} · ${activeRule.material}` : 'Steel 2 mm (default)'}
        {activeRule &&
          ` · t ${activeRule.thickness} · r ${activeRule.bendRadius} · K ${activeRule.kFactor}`}
      </div>
      <div className="flex flex-wrap gap-1">
        {(rules.data ?? []).map((rule) => (
          <Button
            key={rule.name}
            size="sm"
            variant={activeRule?.name === rule.name ? 'default' : 'outline'}
            className="h-6 px-2 text-xs"
            onClick={() => onApplyRule(rule)}
          >
            {rule.name}
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <span className="shrink-0">Stock</span>
        <NumericInput
          id="cad-sheet-stock-width"
          aria-label="Stock sheet width (mm)"
          step={0.01}
          className="h-6 text-xs"
          value={stockWidth}
          onChange={setStockWidth}
        />
        <span>×</span>
        <NumericInput
          id="cad-sheet-stock-height"
          aria-label="Stock sheet height (mm)"
          step={0.01}
          className="h-6 text-xs"
          value={stockHeight}
          onChange={setStockHeight}
        />
        <Button size="sm" className="h-6 shrink-0 px-2 text-xs" onClick={() => void generate()}>
          Flat pattern
        </Button>
      </div>
      {error && <div className="text-xs text-destructive">{error}</div>}
      {pattern && (
        <div className="space-y-1 text-xs text-muted-foreground">
          <FlatPatternPreview pattern={pattern} />
          <div>
            Blank: {pattern.extents.width.toFixed(1)} × {pattern.extents.height.toFixed(1)} mm ·{' '}
            {pattern.area.toFixed(0)} mm² · {pattern.massGrams.toFixed(1)} g
          </div>
          {pattern.bends.map((bend) => (
            <div key={`${bend.featureId}-${bend.edge}`}>
              Bend {bend.edge}: {bend.angle}° r{bend.bendRadius} · allowance{' '}
              {bend.allowance.toFixed(2)} · deduction {bend.deduction.toFixed(2)} · {bend.direction}
            </div>
          ))}
          {pattern.warnings.map((warning) => (
            <div key={warning} className="text-destructive">
              {warning}
            </div>
          ))}
          {pattern.nesting && (
            <div>
              Nesting: {pattern.nesting.count} blanks ({pattern.nesting.columns}×
              {pattern.nesting.rows}
              {pattern.nesting.rotated ? ', rotated' : ''}) ·{' '}
              {formatPercentPoints(pattern.nesting.utilisationPercent, i18n.language)} of stock
            </div>
          )}
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-xs"
              onClick={() => downloadText('flat-pattern.dxf', pattern.dxf, 'application/dxf')}
            >
              DXF
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-xs"
              onClick={() => downloadText('bend-table.csv', pattern.bendTableCsv, 'text/csv')}
            >
              Bend table
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
