import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import type { DrawingMode, DrawingOptions } from '../../functions/illustrator/drawing';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const btn = 'rounded border px-1.5 py-1 text-xs hover:bg-accent';

/**
 * Drawing sidebar (parity §3): Pencil fidelity/smoothness and
 * edit-selected options, Smooth fidelity/precision, brush
 * size/angle/roundness/pressure for Blob/Eraser/Join/Smooth,
 * rubber-band + precise cursor, constrain angle, snap toggles, and
 * the Draw Normal / Behind / Inside mode picker.
 */
export function DrawingPanel({
  options,
  onOptions,
  mode,
  onMode,
  hasContainer,
  onFinishPath,
}: {
  options: DrawingOptions;
  onOptions: (options: DrawingOptions) => void;
  mode: DrawingMode;
  onMode: (mode: DrawingMode) => void;
  hasContainer: boolean;
  onFinishPath: () => void;
}) {
  const set = (patch: Partial<DrawingOptions>) => onOptions({ ...options, ...patch });
  const check = (label: string, key: keyof DrawingOptions) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Checkbox
        checked={Boolean(options[key])}
        onCheckedChange={(e) => set({ [key]: e } as Partial<DrawingOptions>)}
      />
    </label>
  );
  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>Drawing mode</h3>
      <fieldset className="flex gap-1" aria-label="Drawing mode">
        {(
          [
            ['normal', 'Draw Normal'],
            ['behind', 'Draw Behind'],
            ['inside', 'Draw Inside'],
          ] as [DrawingMode, string][]
        ).map(([value, label]) => (
          <Button
            variant="secondary"
            size="sm"
            key={value}
            type="button"
            aria-pressed={mode === value}
            data-highlight-active={mode === value || undefined}
            className={btn}
            onClick={() => onMode(value)}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {mode === 'inside'
          ? hasContainer
            ? 'New artwork is clipped inside the selected object. Switch back to Draw Normal to exit.'
            : 'Select an object or group first — it becomes the clipping container.'
          : mode === 'behind'
            ? 'New artwork lands behind the selected object (or at the back).'
            : 'New artwork lands on top.'}
      </p>
      <Button variant="ghost" size="sm" type="button" className={btn} onClick={onFinishPath}>
        Finish path (Enter / Esc)
      </Button>

      <h3 className={panelHeading}>Pencil</h3>
      <Num label="Fidelity" value={options.fidelity} onCommit={(v) => set({ fidelity: v })} />
      <Num label="Smoothness" value={options.smoothness} onCommit={(v) => set({ smoothness: v })} />
      {check('Fill new pencil strokes', 'pencilFillNew')}
      {check('Keep selected', 'pencilKeepSelected')}
      {check('Edit selected paths', 'pencilEditSelected')}
      <Num
        label="Within range (pt)"
        value={options.pencilEditRange}
        onCommit={(v) => set({ pencilEditRange: v })}
      />

      <h3 className={panelHeading}>Smooth</h3>
      <Num
        label="Fidelity"
        value={options.smoothFidelity}
        onCommit={(v) => set({ smoothFidelity: v })}
      />
      <Num
        label="Precision"
        value={options.smoothPrecision}
        onCommit={(v) => set({ smoothPrecision: v })}
      />

      <h3 className={panelHeading}>Brush (Blob / Eraser / Join)</h3>
      <Num label="Size (pt)" value={options.brushSize} onCommit={(v) => set({ brushSize: v })} />
      <Num label="Angle" value={options.brushAngle} onCommit={(v) => set({ brushAngle: v })} />
      <Num
        label="Roundness %"
        value={options.brushRoundness}
        onCommit={(v) => set({ brushRoundness: v })}
      />
      <Num
        label="Pressure variation %"
        value={options.pressureVariation}
        onCommit={(v) => set({ pressureVariation: v })}
      />

      <h3 className={panelHeading}>Pen &amp; guides</h3>
      {check('Rubber-band preview', 'rubberBand')}
      {check('Precise cursor', 'preciseCursor')}
      {check('Smart Guides', 'smartGuides')}
      {check('Snap to point', 'snapToPoint')}
      {check('Snap to glyph', 'snapToGlyph')}
      {check('Snap to intersection', 'snapToIntersection')}
      {check('Snap to tangent', 'snapToTangent')}
      {check('Pencil pressure width', 'pencilPressureWidth')}
      <Num
        label="Constrain angle °"
        value={options.constrainAngle}
        onCommit={(v) => set({ constrainAngle: v })}
      />
      <Sel
        label="Snap to grid"
        value="document"
        options={[['document', 'Document setting']]}
        onCommit={() => undefined}
      />
      <p className="text-xs text-muted-foreground">
        Pen: click for a corner, drag for smooth handles, Alt-click an anchor to convert, click an
        open endpoint to continue, click the first anchor to close. Curvature: click points,
        double-click a point for a corner, drag existing points, Alt-click removes. Knife: drag
        freehand, Alt for a straight cut.
      </p>
    </div>
  );
}
