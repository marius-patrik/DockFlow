import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import type { LivePaintGapSize } from '../../functions/illustrator/model';
import { Num, panelHeading, panelSection, Sel } from './panel-controls';

const btn = 'rounded border px-1.5 py-1 text-xs hover:bg-accent disabled:opacity-50';

export interface PaintOptions {
  /** Current fill colour for Shape Builder / Live Paint faces. */
  fillColor: string;
  gapSize: LivePaintGapSize;
  gap: number;
  /** Shape Builder gap detection distance, points. */
  builderGap: number;
  mergeSameFill: boolean;
}
export const defaultPaintOptions = (): PaintOptions => ({
  fillColor: '#e03131',
  gapSize: 'small',
  gap: 6,
  builderGap: 0,
  mergeSameFill: true,
});

/**
 * Paint sidebar (parity §3): Shape Builder (Shift+M) merge/delete with
 * gap detection, Live Paint Bucket (K) / Selection (Shift+L) group
 * make/expand/release + gap options, and Shaper group face editing.
 */
export function PaintPanel({
  options,
  onOptions,
  hasSelection,
  livePaintGroupId,
  shaperChildren,
  paintSelection,
  onMakeLivePaint,
  onExpandLivePaint,
  onReleaseLivePaint,
  onGapChange,
  onRecolourSelection,
  onEditShaperChild,
}: {
  options: PaintOptions;
  onOptions: (options: PaintOptions) => void;
  hasSelection: boolean;
  livePaintGroupId: string | null;
  shaperChildren: { id: string; name: string }[];
  paintSelection: { faceId: string | null; edgeId: string | null } | null;
  onMakeLivePaint: () => void;
  onExpandLivePaint: () => void;
  onReleaseLivePaint: () => void;
  onGapChange: (gapSize: LivePaintGapSize, gap: number) => void;
  onRecolourSelection: () => void;
  onEditShaperChild: (
    childId: string,
    edit: {
      dx?: number | undefined;
      dy?: number | undefined;
      scale?: number | undefined;
      recolour?: boolean;
    },
  ) => void;
}) {
  const set = (patch: Partial<PaintOptions>) => onOptions({ ...options, ...patch });
  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>Shape Builder / Live Paint</h3>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Current fill</span>
        <ColorPicker value={options.fillColor} onChange={(fillColor) => set({ fillColor })} />
      </div>
      <p className="text-xs text-muted-foreground">
        Shape Builder (Shift+M): drag across faces to merge with the current fill, Alt-click deletes
        a face, Shift+Alt-click picks its colour. Live Paint Bucket (K) fills faces / strokes edges;
        Live Paint Selection (Shift+L) selects a face or edge to recolour.
      </p>
      <Num
        label="Builder gap detection (pt)"
        value={options.builderGap}
        onCommit={(builderGap) => set({ builderGap: Math.max(0, builderGap) })}
      />
      <h3 className={panelHeading}>Live Paint group</h3>
      <Sel
        label="Gap options"
        value={options.gapSize}
        options={[
          ['small', 'Small gaps'],
          ['medium', 'Medium gaps'],
          ['large', 'Large gaps'],
          ['custom', 'Custom'],
        ]}
        onCommit={(gapSize) => {
          set({ gapSize });
          onGapChange(gapSize, options.gap);
        }}
      />
      {options.gapSize === 'custom' && (
        <Num
          label="Custom gap (pt)"
          value={options.gap}
          onCommit={(gap) => {
            set({ gap });
            onGapChange('custom', gap);
          }}
        />
      )}
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={!hasSelection}
          onClick={onMakeLivePaint}
        >
          Make Live Paint
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={!livePaintGroupId}
          onClick={onExpandLivePaint}
        >
          Expand
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className={btn}
          disabled={!livePaintGroupId}
          onClick={onReleaseLivePaint}
        >
          Release
        </Button>
      </div>
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Merge same-fill faces on expand</span>
        <Checkbox
          checked={options.mergeSameFill}
          onCheckedChange={(e) => set({ mergeSameFill: e })}
        />
      </label>
      {paintSelection && (paintSelection.faceId || paintSelection.edgeId) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">
            {paintSelection.edgeId ? 'Edge selected' : 'Face selected'}
          </span>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={onRecolourSelection}
          >
            Recolour with current fill
          </Button>
        </div>
      )}
      <h3 className={panelHeading}>Shaper group</h3>
      <p className="text-xs text-muted-foreground">
        Shaper (Shift+N): draw a rough shape to recognise it into the group; scribble across two
        shapes to combine them, across one to delete the region. Edit a recognised shape below.
      </p>
      {shaperChildren.length === 0 && (
        <p className="text-xs text-muted-foreground">Select a Shaper group to edit its shapes.</p>
      )}
      {shaperChildren.map((child) => (
        <div key={child.id} className="flex items-center justify-between gap-1 text-xs">
          <span className="min-w-0 truncate">{child.name}</span>
          <span className="flex shrink-0 gap-1">
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => onEditShaperChild(child.id, { dx: -10 })}
            >
              ←
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => onEditShaperChild(child.id, { dx: 10 })}
            >
              →
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => onEditShaperChild(child.id, { scale: 1.1 })}
            >
              Grow
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => onEditShaperChild(child.id, { scale: 0.9 })}
            >
              Shrink
            </Button>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              className={btn}
              onClick={() => onEditShaperChild(child.id, { recolour: true })}
            >
              Recolour
            </Button>
          </span>
        </div>
      ))}
    </div>
  );
}
