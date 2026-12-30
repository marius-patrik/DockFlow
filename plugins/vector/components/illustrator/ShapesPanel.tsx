import { Button } from '@dockflow/lib/components/ui/button';
import { useEffect, useRef, useState } from 'react';
import { createShapeNode } from '../../functions/illustrator/create-shape-node';
import { expandShape } from '../../functions/illustrator/expand-shape';
import { formatVectorMeasurement } from '../../functions/illustrator/format-vector-measurement';
import { loadVectorPreferences } from '../../functions/illustrator/load-vector-preferences';
import {
  type CornerType,
  defaultAppearance,
  newId,
  type VectorDocument,
  type VectorNode,
  widestStrokeWidth,
} from '../../functions/illustrator/model';
import { VECTOR_PREFERENCES_EVENT } from '../../functions/illustrator/preferences';
import { resolveVectorCornerRadius as vectorCornerRadius } from '../../functions/illustrator/resolve-vector-corner-radius';
import { shapeBounds } from '../../functions/illustrator/shape-bounds';
import { shapeProperties } from '../../functions/illustrator/shape-properties';
import { shapeSvgElement } from '../../functions/illustrator/shape-svg-element';
import type { PrimitiveKind, ShapeNode, ShapeSpec } from '../../functions/illustrator/shapes';
import { updateLiveShape } from '../../functions/illustrator/update-live-shape';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

const KINDS: [PrimitiveKind, string][] = [
  ['rectangle', 'Rectangle (M)'],
  ['rounded-rectangle', 'Rounded Rectangle'],
  ['ellipse', 'Ellipse (L)'],
  ['polygon', 'Polygon'],
  ['star', 'Star'],
  ['line', 'Line Segment (\\)'],
  ['arc', 'Arc'],
  ['spiral', 'Spiral'],
  ['rectangular-grid', 'Rectangular Grid'],
  ['polar-grid', 'Polar Grid'],
  ['flare', 'Flare'],
];
const CORNER_TYPES: [CornerType, string][] = [
  ['round', 'Round'],
  ['inverted', 'Inverted'],
  ['chamfer', 'Chamfer'],
];
const btn = 'rounded border px-1.5 py-1 text-xs hover:bg-accent';

/**
 * Shapes sidebar (parity §3/§4): click-dialog creation for every
 * primitive, Live Shape properties for the selected shape (per-corner
 * radius/type with link toggle, pie, sides, star inner radius,
 * rotation), canvas-widget hints, geometric/preview bounds
 * preference and Expand Shape.
 */
export function ShapesPanel({
  doc,
  selected,
  commit,
  select,
}: {
  doc: VectorDocument;
  selected: VectorNode | null;
  commit: (doc: VectorDocument) => void;
  select: (id: string | null) => void;
}) {
  const cornerRadiusEdited = useRef(false);
  const [spec, setSpec] = useState<ShapeSpec>(() => ({
    kind: 'rounded-rectangle',
    x: 100,
    y: 100,
    width: 200,
    height: 140,
    sides: 6,
    cornerRadius: vectorCornerRadius(loadVectorPreferences()),
    starInnerRatio: 0.5,
    length: 200,
    angle: -30,
    decay: 80,
    segments: 10,
    rows: 4,
    columns: 4,
    skew: 0,
    concentricDividers: 4,
    radialDividers: 8,
    haloRadius: 120,
    rings: 4,
    rays: 12,
  }));
  const patch = (p: Partial<ShapeSpec>) => setSpec((s) => ({ ...s, ...p }));
  // Corner-radius preference seeds new shapes live until the user
  // edits the radius field directly in this panel.
  useEffect(() => {
    const sync = () => {
      if (!cornerRadiusEdited.current) {
        const cornerRadius = vectorCornerRadius(loadVectorPreferences());
        setSpec((s) => ({ ...s, cornerRadius }));
      }
    };
    window.addEventListener(VECTOR_PREFERENCES_EVENT, sync);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, sync);
  }, []);
  const vectorPrefs = loadVectorPreferences();
  const shape = selected?.kind === 'shape' ? (selected as ShapeNode) : null;
  const replace = (next: VectorNode) =>
    commit({ ...doc, nodes: doc.nodes.map((n) => (n.id === next.id ? next : n)) });

  return (
    <div className={panelSection}>
      <h3 className={panelHeading}>New shape</h3>
      <Sel label="Tool" value={spec.kind} options={KINDS} onCommit={(kind) => patch({ kind })} />
      <Num label="X" value={spec.x ?? 0} onCommit={(x) => patch({ x })} />
      <Num label="Y" value={spec.y ?? 0} onCommit={(y) => patch({ y })} />
      <Num label="Width" value={spec.width ?? 100} onCommit={(width) => patch({ width })} />
      <Num label="Height" value={spec.height ?? 100} onCommit={(height) => patch({ height })} />
      {(spec.kind === 'polygon' || spec.kind === 'star') && (
        <Num
          label={spec.kind === 'star' ? 'Points' : 'Sides'}
          value={spec.sides ?? 6}
          onCommit={(sides) => patch({ sides })}
        />
      )}
      {spec.kind === 'star' && (
        <Num
          label="Inner radius %"
          value={(spec.starInnerRatio ?? 0.5) * 100}
          onCommit={(v) => patch({ starInnerRatio: v / 100 })}
        />
      )}
      {(spec.kind === 'rounded-rectangle' || spec.kind === 'polygon' || spec.kind === 'star') && (
        <Num
          label="Corner radius"
          value={spec.cornerRadius ?? 0}
          onCommit={(cornerRadius) => {
            cornerRadiusEdited.current = true;
            patch({ cornerRadius });
          }}
        />
      )}
      {spec.kind === 'ellipse' && (
        <>
          <Num
            label="Pie start °"
            value={spec.pieStart ?? 0}
            onCommit={(pieStart) => patch({ pieStart, pieEnd: spec.pieEnd ?? 270 })}
          />
          <Num
            label="Pie end °"
            value={spec.pieEnd ?? 360}
            onCommit={(pieEnd) => patch({ pieEnd, pieStart: spec.pieStart ?? 0 })}
          />
        </>
      )}
      {spec.kind === 'line' && (
        <>
          <Num label="Length" value={spec.length ?? 200} onCommit={(length) => patch({ length })} />
          <Num label="Angle °" value={spec.angle ?? 0} onCommit={(angle) => patch({ angle })} />
        </>
      )}
      {spec.kind === 'arc' && (
        <>
          <Num label="Sweep °" value={spec.angle ?? 90} onCommit={(angle) => patch({ angle })} />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={spec.filled ?? false}
              onChange={(e) => patch({ filled: e.target.checked })}
            />
            Filled (closed pie)
          </label>
        </>
      )}
      {spec.kind === 'spiral' && (
        <>
          <Num label="Decay %" value={spec.decay ?? 80} onCommit={(decay) => patch({ decay })} />
          <Num
            label="Segments"
            value={spec.segments ?? 10}
            onCommit={(segments) => patch({ segments })}
          />
          <Sel
            label="Style"
            value={spec.style ?? 'clockwise'}
            options={[
              ['clockwise', 'Clockwise'],
              ['counterclockwise', 'Counterclockwise'],
            ]}
            onCommit={(style) => patch({ style })}
          />
        </>
      )}
      {spec.kind === 'rectangular-grid' && (
        <>
          <Num label="Rows" value={spec.rows ?? 4} onCommit={(rows) => patch({ rows })} />
          <Num
            label="Columns"
            value={spec.columns ?? 4}
            onCommit={(columns) => patch({ columns })}
          />
          <Num label="Skew %" value={spec.skew ?? 0} onCommit={(skew) => patch({ skew })} />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={spec.useOutsideAsFrame ?? false}
              onChange={(e) => patch({ useOutsideAsFrame: e.target.checked })}
            />
            Use outside rectangle as frame
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={spec.filled ?? false}
              onChange={(e) => patch({ filled: e.target.checked })}
            />
            Fill grid
          </label>
        </>
      )}
      {spec.kind === 'polar-grid' && (
        <>
          <Num
            label="Concentric dividers"
            value={spec.concentricDividers ?? 4}
            onCommit={(concentricDividers) => patch({ concentricDividers })}
          />
          <Num
            label="Radial dividers"
            value={spec.radialDividers ?? 8}
            onCommit={(radialDividers) => patch({ radialDividers })}
          />
          <Num label="Skew %" value={spec.skew ?? 0} onCommit={(skew) => patch({ skew })} />
        </>
      )}
      {spec.kind === 'flare' && (
        <>
          <Num
            label="Halo radius"
            value={spec.haloRadius ?? 120}
            onCommit={(haloRadius) => patch({ haloRadius })}
          />
          <Num label="Rings" value={spec.rings ?? 4} onCommit={(rings) => patch({ rings })} />
          <Num label="Rays" value={spec.rays ?? 12} onCommit={(rays) => patch({ rays })} />
        </>
      )}
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className={btn}
        onClick={() => {
          const node = createShapeNode(
            spec,
            structuredClone(selected?.appearance ?? defaultAppearance()),
            newId,
          );
          commit({ ...doc, nodes: [...doc.nodes, { ...node, layerId: doc.activeLayerId }] });
          select(node.id);
        }}
      >
        Create shape
      </Button>
      <p className="text-caption text-muted-foreground">
        Drag on canvas with a shape tool: Alt draws from centre, Shift constrains, arrow keys adjust
        sides/radius, Space moves the shape in progress, ~ duplicates along the drag.
      </p>

      <h3 className={panelHeading}>Live Shape</h3>
      {!shape && <p className="text-xs text-muted-foreground">Select a shape to edit it live.</p>}
      {shape && (
        <>
          <Num label="X" value={shape.x} onCommit={(x) => replace({ ...shape, x })} />
          <Num label="Y" value={shape.y} onCommit={(y) => replace({ ...shape, y })} />
          <Num
            label="Width"
            value={shape.width}
            onCommit={(width) => replace({ ...shape, width })}
          />
          <Num
            label="Height"
            value={shape.height}
            onCommit={(height) => replace({ ...shape, height })}
          />
          <Num
            label="Rotation °"
            value={shape.live?.rotation ?? 0}
            onCommit={(rotation) => replace(updateLiveShape(shape, { rotation }))}
          />
          {shape.shape === 'polygon' && (
            <>
              <Num
                label={shape.live?.starInnerRatio ? 'Points' : 'Sides'}
                value={shape.sides ?? 6}
                onCommit={(sides) => replace(updateLiveShape(shape, { sides }))}
              />
              <Num
                label="Corner radius"
                value={shape.live?.cornerRadii?.[0] ?? 0}
                onCommit={(r) => replace(updateLiveShape(shape, { cornerRadii: [r, r, r, r] }))}
              />
              <Num
                label="Star inner % (0 = polygon)"
                value={(shape.live?.starInnerRatio ?? 0) * 100}
                onCommit={(v) =>
                  replace(updateLiveShape(shape, { starInnerRatio: v > 0 ? v / 100 : undefined }))
                }
              />
            </>
          )}
          {shape.shape === 'ellipse' && (
            <>
              <Num
                label="Pie start °"
                value={shape.live?.pieStart ?? 0}
                onCommit={(pieStart) =>
                  replace(updateLiveShape(shape, { pieStart, pieEnd: shape.live?.pieEnd ?? 270 }))
                }
              />
              <Num
                label="Pie end °"
                value={shape.live?.pieEnd ?? 360}
                onCommit={(pieEnd) =>
                  replace(updateLiveShape(shape, { pieEnd, pieStart: shape.live?.pieStart ?? 0 }))
                }
              />
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className={btn}
                onClick={() =>
                  replace(updateLiveShape(shape, { pieStart: undefined, pieEnd: undefined }))
                }
              >
                Full ellipse
              </Button>
            </>
          )}
          {shape.shape === 'rect' && (
            <>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={shape.live?.cornerRadiusLinked ?? false}
                  onChange={(e) =>
                    replace(updateLiveShape(shape, { cornerRadiusLinked: e.target.checked }))
                  }
                />
                Link corner radii
              </label>
              {(['TL', 'TR', 'BR', 'BL'] as const).map((corner, i) => (
                <div key={corner} className="space-y-1">
                  <Num
                    label={`Radius ${corner}`}
                    value={shape.live?.cornerRadii?.[i] ?? 0}
                    onCommit={(r) => {
                      const radii = [...(shape.live?.cornerRadii ?? [0, 0, 0, 0])] as [
                        number,
                        number,
                        number,
                        number,
                      ];
                      radii[i] = r;
                      replace(updateLiveShape(shape, { cornerRadii: radii }));
                    }}
                  />
                  <Sel
                    label={`Corner ${corner}`}
                    value={shape.live?.cornerTypes?.[i] ?? 'round'}
                    options={CORNER_TYPES}
                    onCommit={(t) => {
                      const types = [
                        ...(shape.live?.cornerTypes ?? ['round', 'round', 'round', 'round']),
                      ] as [CornerType, CornerType, CornerType, CornerType];
                      types[i] = t;
                      replace(updateLiveShape(shape, { cornerTypes: types }));
                    }}
                  />
                </div>
              ))}
            </>
          )}
          <p className="text-caption text-muted-foreground">
            {Object.entries(shapeProperties(shape))
              .map(([k, v]) => `${k}: ${typeof v === 'number' ? Math.round(v * 100) / 100 : v}`)
              .join(' · ')}
          </p>
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={doc.viewPrefs.usePreviewBounds}
              onChange={(event) =>
                commit({
                  ...doc,
                  viewPrefs: { ...doc.viewPrefs, usePreviewBounds: event.target.checked },
                })
              }
            />
            Use preview bounds (include stroke)
          </label>
          <p className="text-caption text-muted-foreground">
            Geometric bounds {formatVectorMeasurement(vectorPrefs, shapeBounds(shape).width)}×
            {formatVectorMeasurement(vectorPrefs, shapeBounds(shape).height)} · preview (
            {formatVectorMeasurement(vectorPrefs, widestStrokeWidth(shape), 'stroke')} stroke){' '}
            {formatVectorMeasurement(
              vectorPrefs,
              shapeBounds(shape, 'preview', widestStrokeWidth(shape)).width,
            )}
            ×
            {formatVectorMeasurement(
              vectorPrefs,
              shapeBounds(shape, 'preview', widestStrokeWidth(shape)).height,
            )}
            {shapeSvgElement(shape) ? ` · SVG ${shapeSvgElement(shape)}` : ' · SVG path'}
          </p>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={btn}
            onClick={() => replace(expandShape(shape))}
          >
            Expand Shape
          </Button>
        </>
      )}
    </div>
  );
}
