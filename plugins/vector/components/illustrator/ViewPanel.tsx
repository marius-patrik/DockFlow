import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useState } from 'react';

import { alignNodeToPixelGrid } from '../../functions/illustrator/align-node-to-pixel-grid';
import { allArtboardsBounds } from '../../functions/illustrator/all-artboards-bounds';
import { applyPerspectivePreset } from '../../functions/illustrator/apply-perspective-preset';
import { definePerspectiveGrid } from '../../functions/illustrator/define-perspective-grid';
import { deletePerspectivePreset } from '../../functions/illustrator/delete-perspective-preset';
import { guidesFromSelection } from '../../functions/illustrator/guides-from-selection';
import { infoReadout } from '../../functions/illustrator/info-readout';
import type { Vec, VectorDocument } from '../../functions/illustrator/model';
import { moveInPlane } from '../../functions/illustrator/move-in-plane';
import { navigatorCentre } from '../../functions/illustrator/navigator-centre';
import { navigatorGeometry } from '../../functions/illustrator/navigator-geometry';
import { ILLUSTRATOR_OVERLAY_STROKE_WIDTH } from '../../functions/illustrator/overlay-stroke-widths';
import { previewStatus } from '../../functions/illustrator/preview-status';
import { releaseGuides } from '../../functions/illustrator/release-guides';
import { savePerspectivePreset } from '../../functions/illustrator/save-perspective-preset';
import type { ViewState } from '../../functions/illustrator/view-system';
import { zoomAtPoint } from '../../functions/illustrator/zoom-at-point';
import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Checkbox checked={checked} onCheckedChange={(e) => onChange(e)} />
    </label>
  );
}

/**
 * View sidebar (slice 28, parity §18): rulers/grid/guides prefs, pixel
 * snapping, trim/presentation, preview mode, zoom + navigator, view
 * rotation, Info readout, Define Perspective Grid + presets/locks and
 * in-plane perspective moves. All state lives in the document viewPrefs
 * / perspective grid, so it persists and projects to MCP identically.
 */
export function ViewPanel({
  doc,
  selectedIds,
  cursor,
  view,
  viewport,
  onDoc,
  onView,
  onStatus,
}: {
  doc: VectorDocument;
  selectedIds: string[];
  cursor: Vec | null;
  view: ViewState;
  viewport: { width: number; height: number };
  onDoc: (doc: VectorDocument, label?: string) => void;
  onView: (view: ViewState) => void;
  onStatus: (status: string) => void;
}) {
  const [presetName, setPresetName] = useState('My perspective');
  const prefs = doc.viewPrefs;
  const setPrefs = (patch: Partial<VectorDocument['viewPrefs']>, label = 'View preferences') =>
    onDoc({ ...doc, viewPrefs: { ...prefs, ...patch } }, label);
  const info = infoReadout(doc, cursor, selectedIds);
  const preview = previewStatus(
    prefs.previewMode,
    typeof navigator !== 'undefined' && 'gpu' in navigator,
  );
  const bounds = allArtboardsBounds(doc);
  const thumb = { width: 180, height: 120 };
  const navigatorGeo = navigatorGeometry(bounds, view, viewport, thumb);
  const centre = { x: viewport.width / 2, y: viewport.height / 2 };

  return (
    <div>
      <section className={panelSection}>
        <h3 className={panelHeading}>Info</h3>
        <p className="text-xs text-muted-foreground">{info.cursorLabel}</p>
        <p className="text-xs text-muted-foreground">
          {info.selectionLabel}
          {info.colourUnderCursor ? ` · ${info.colourNodeName}: ${info.colourUnderCursor}` : ''}
        </p>
        <p className="text-xs text-muted-foreground">
          Zoom {Math.round(view.scale * 100)}% · {preview.note}
        </p>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Zoom &amp; navigator</h3>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" onClick={() => onView(zoomAtPoint(view, centre, 1.25))}>
            Zoom in
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onView(zoomAtPoint(view, centre, 0.8))}
          >
            Zoom out
          </Button>
          <Button size="sm" variant="outline" onClick={() => onView({ ...view, scale: 1 })}>
            100%
          </Button>
        </div>
        <Toggle
          label="Animated zoom"
          checked={prefs.animatedZoom}
          onChange={(v) => setPrefs({ animatedZoom: v })}
        />
        <Toggle
          label="Scrubby zoom"
          checked={prefs.scrubbyZoom}
          onChange={(v) => setPrefs({ scrubbyZoom: v })}
        />
        <Button
          variant="plain"
          size="none"
          type="button"
          className="block rounded border p-0"
          aria-label="Navigator thumbnail — click to centre the view, arrow keys to pan"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            // Keyboard activation (detail 0) centres on the document centre.
            const point =
              event.detail === 0
                ? { x: thumb.width / 2, y: thumb.height / 2 }
                : { x: event.clientX - rect.left, y: event.clientY - rect.top };
            onView(navigatorCentre(bounds, point, navigatorGeo, view, viewport));
          }}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 10 : 40;
            let { offsetX, offsetY } = view;
            if (event.key === 'ArrowLeft') offsetX += step;
            else if (event.key === 'ArrowRight') offsetX -= step;
            else if (event.key === 'ArrowUp') offsetY += step;
            else if (event.key === 'ArrowDown') offsetY -= step;
            else return;
            event.preventDefault();
            onView({ ...view, offsetX, offsetY });
          }}
        >
          <svg width={thumb.width} height={thumb.height} className="block" aria-hidden="true">
            <rect x={0} y={0} width={thumb.width} height={thumb.height} fill="transparent" />
            {doc.artboards.map((board) => (
              <rect
                key={board.id}
                x={(board.x - bounds.x) * navigatorGeo.scale}
                y={(board.y - bounds.y) * navigatorGeo.scale}
                width={board.width * navigatorGeo.scale}
                height={board.height * navigatorGeo.scale}
                fill="none"
                stroke="var(--muted-foreground)"
              />
            ))}
            <rect
              x={navigatorGeo.viewRect.x}
              y={navigatorGeo.viewRect.y}
              width={navigatorGeo.viewRect.width}
              height={navigatorGeo.viewRect.height}
              fill="none"
              stroke="var(--ring)"
              strokeWidth={ILLUSTRATOR_OVERLAY_STROKE_WIDTH}
            />
          </svg>
        </Button>
        <Num
          label="View rotation °"
          value={prefs.viewRotation}
          min={-180}
          max={180}
          onCommit={(v) => setPrefs({ viewRotation: v }, 'Rotate view')}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => setPrefs({ viewRotation: 0 }, 'Reset view rotation')}
        >
          Reset rotation
        </Button>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Rulers, grid &amp; guides</h3>
        <Toggle
          label="Show rulers"
          checked={prefs.rulers}
          onChange={(v) => setPrefs({ rulers: v })}
        />
        <Sel
          label="Ruler unit"
          value={prefs.rulerUnit}
          options={[
            ['pt', 'Points'],
            ['mm', 'Millimetres'],
            ['cm', 'Centimetres'],
            ['in', 'Inches'],
            ['px', 'Pixels'],
          ]}
          onCommit={(v) => setPrefs({ rulerUnit: v })}
        />
        <Toggle
          label="Global rulers (off = artboard)"
          checked={prefs.globalRulers}
          onChange={(v) => setPrefs({ globalRulers: v })}
        />
        <Num
          label="Ruler origin X"
          value={prefs.rulerOrigin.x}
          onCommit={(v) => setPrefs({ rulerOrigin: { ...prefs.rulerOrigin, x: v } })}
        />
        <Num
          label="Ruler origin Y"
          value={prefs.rulerOrigin.y}
          onCommit={(v) => setPrefs({ rulerOrigin: { ...prefs.rulerOrigin, y: v } })}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => setPrefs({ rulerOrigin: { x: 0, y: 0 } })}
        >
          Reset ruler origin
        </Button>
        <Toggle label="Show grid" checked={prefs.grid} onChange={(v) => setPrefs({ grid: v })} />
        <Num
          label="Grid spacing"
          value={prefs.gridSpacing}
          min={1}
          onCommit={(v) => setPrefs({ gridSpacing: v })}
        />
        <Num
          label="Grid subdivisions"
          value={prefs.gridSubdivisions}
          min={1}
          max={50}
          onCommit={(v) => setPrefs({ gridSubdivisions: v })}
        />
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Grid colour</span>
          <ColorPicker
            compact
            value={prefs.gridColor}
            onChange={(value) => setPrefs({ gridColor: value })}
          />
        </div>
        <Toggle
          label="Grid in front"
          checked={prefs.gridInFront}
          onChange={(v) => setPrefs({ gridInFront: v })}
        />
        <Toggle
          label="Snap to grid"
          checked={prefs.snapToGrid}
          onChange={(v) => setPrefs({ snapToGrid: v })}
        />
        <Sel
          label="Guide style"
          value={prefs.guideStyle}
          options={[
            ['solid', 'Solid'],
            ['dashed', 'Dashed'],
          ]}
          onCommit={(v) => setPrefs({ guideStyle: v })}
        />
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Guide colour</span>
          <ColorPicker
            compact
            value={prefs.guideColor}
            onChange={(value) => setPrefs({ guideColor: value })}
          />
        </div>
        <Toggle
          label="Lock guides"
          checked={prefs.guidesLocked}
          onChange={(v) => setPrefs({ guidesLocked: v })}
        />
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={() => {
              const guides = guidesFromSelection(doc, selectedIds);
              onDoc({ ...doc, guides: [...doc.guides, ...guides] }, 'Make guides');
              onStatus(`Made ${guides.length} guides`);
            }}
          >
            Make guides
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={doc.guides.length === 0 || prefs.guidesLocked}
            onClick={() => onDoc(releaseGuides(doc), 'Release guides')}
          >
            Release guides
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={doc.guides.length === 0 || prefs.guidesLocked}
            onClick={() => onDoc({ ...doc, guides: [] }, 'Clear guides')}
          >
            Clear guides
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {doc.guides.length} guides · drag from a ruler to add one
        </p>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Preview</h3>
        <Sel
          label="Preview mode"
          value={prefs.previewMode}
          options={[
            ['gpu', 'GPU preview'],
            ['cpu', 'CPU preview'],
            ['outline', 'Outline preview'],
          ]}
          onCommit={(v) =>
            setPrefs({ previewMode: v, outlinePreview: v === 'outline' }, 'Preview mode')
          }
        />
        <Toggle
          label="Trim view"
          checked={prefs.trimView}
          onChange={(v) => setPrefs({ trimView: v })}
        />
        <Toggle
          label="Presentation mode"
          checked={prefs.presentationMode}
          onChange={(v) => setPrefs({ presentationMode: v })}
        />
        <Toggle
          label="Snap to pixel"
          checked={prefs.snapToPixel}
          onChange={(v) => setPrefs({ snapToPixel: v })}
        />
        <Toggle
          label="Pixel preview"
          checked={prefs.pixelPreview}
          onChange={(v) => setPrefs({ pixelPreview: v })}
        />
        <Toggle
          label="Align new objects to pixel grid"
          checked={prefs.alignNewObjectsToPixelGrid}
          onChange={(v) => setPrefs({ alignNewObjectsToPixelGrid: v })}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={selectedIds.length === 0}
          onClick={() =>
            onDoc(
              {
                ...doc,
                nodes: doc.nodes.map((n) =>
                  selectedIds.includes(n.id) ? alignNodeToPixelGrid(n) : n,
                ),
              },
              'Align to pixel grid',
            )
          }
        >
          Align selection to pixel grid
        </Button>
      </section>

      <section className={panelSection}>
        <h3 className={panelHeading}>Perspective grid</h3>
        <Toggle
          label="Show grid (Shift+P)"
          checked={doc.perspective.visible}
          onChange={(v) =>
            onDoc(
              { ...doc, perspective: definePerspectiveGrid(doc.perspective, { visible: v }) },
              'Perspective grid',
            )
          }
        />
        <Sel
          label="Type"
          value={doc.perspective.type}
          options={[
            ['one-point', 'One-point'],
            ['two-point', 'Two-point'],
            ['three-point', 'Three-point'],
          ]}
          onCommit={(v) =>
            onDoc({ ...doc, perspective: definePerspectiveGrid(doc.perspective, { type: v }) })
          }
        />
        <Sel
          label="Active plane"
          value={doc.perspective.activePlane}
          options={[
            ['left', 'Left'],
            ['right', 'Right'],
            ['horizontal', 'Horizontal'],
          ]}
          onCommit={(v) =>
            onDoc(
              { ...doc, perspective: definePerspectiveGrid(doc.perspective, { activePlane: v }) },
              'Perspective plane',
            )
          }
        />
        <Num
          label="Scale"
          value={doc.perspective.scale}
          step={0.1}
          min={0.05}
          onCommit={(v) =>
            onDoc({ ...doc, perspective: definePerspectiveGrid(doc.perspective, { scale: v }) })
          }
        />
        <Num
          label="Viewing angle °"
          value={doc.perspective.viewingAngle}
          min={1}
          max={179}
          onCommit={(v) =>
            onDoc({
              ...doc,
              perspective: definePerspectiveGrid(doc.perspective, { viewingAngle: v }),
            })
          }
        />
        <Num
          label="Viewing distance"
          value={doc.perspective.viewingDistance}
          min={10}
          onCommit={(v) =>
            onDoc({
              ...doc,
              perspective: definePerspectiveGrid(doc.perspective, { viewingDistance: v }),
            })
          }
        />
        <Num
          label="Horizon height"
          value={doc.perspective.horizonY}
          onCommit={(v) =>
            onDoc({ ...doc, perspective: definePerspectiveGrid(doc.perspective, { horizonY: v }) })
          }
        />
        <Num
          label="Gridline spacing"
          value={doc.perspective.spacing}
          min={4}
          onCommit={(v) =>
            onDoc({ ...doc, perspective: definePerspectiveGrid(doc.perspective, { spacing: v }) })
          }
        />
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Grid colour</span>
          <ColorPicker
            compact
            value={doc.perspective.color}
            onChange={(value) =>
              onDoc({
                ...doc,
                perspective: definePerspectiveGrid(doc.perspective, { color: value }),
              })
            }
          />
        </div>
        <Num
          label="Grid opacity"
          value={doc.perspective.opacity}
          step={0.05}
          min={0}
          max={1}
          onCommit={(v) =>
            onDoc({ ...doc, perspective: definePerspectiveGrid(doc.perspective, { opacity: v }) })
          }
        />
        <Toggle
          label="Lock grid"
          checked={doc.perspective.locked}
          onChange={(v) => onDoc({ ...doc, perspective: { ...doc.perspective, locked: v } })}
        />
        <Toggle
          label="Lock station point"
          checked={doc.perspective.lockStationPoint}
          onChange={(v) =>
            onDoc({ ...doc, perspective: { ...doc.perspective, lockStationPoint: v } })
          }
        />
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Preset name</span>
          <Input
            className="w-32 rounded border bg-transparent px-1 py-0.5"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            onClick={() => onDoc(savePerspectivePreset(doc, presetName), 'Save perspective preset')}
          >
            Save preset
          </Button>
          {(doc.perspectivePresets ?? []).map((preset) => (
            <span key={preset.id} className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onDoc(applyPerspectivePreset(doc, preset.id), 'Apply perspective preset')
                }
              >
                {preset.name}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-label={`Delete ${preset.name}`}
                className="text-xs"
                onClick={() =>
                  onDoc(deletePerspectivePreset(doc, preset.id), 'Delete perspective preset')
                }
              >
                ✕
              </Button>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={selectedIds.length === 0}
            onClick={() =>
              onDoc(
                {
                  ...doc,
                  nodes: doc.nodes.map((n) =>
                    selectedIds.includes(n.id)
                      ? moveInPlane(
                          n,
                          doc.perspective,
                          doc.perspective.activePlane,
                          doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 },
                          0.1,
                          0,
                        )
                      : n,
                  ),
                },
                'Move in perspective plane',
              )
            }
          >
            Move selection in plane →
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={selectedIds.length === 0}
            onClick={() =>
              onDoc(
                {
                  ...doc,
                  nodes: doc.nodes.map((n) =>
                    selectedIds.includes(n.id)
                      ? moveInPlane(
                          n,
                          doc.perspective,
                          doc.perspective.activePlane,
                          doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 },
                          0,
                          0,
                          1.1,
                        )
                      : n,
                  ),
                },
                'Scale in perspective plane',
              )
            }
          >
            Scale in plane +10%
          </Button>
        </div>
      </section>
    </div>
  );
}
