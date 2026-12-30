import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
=======
import { panView } from '@dockflow/plugin-pcb/functions/pan-view';
>>>>>>> origin/agent/fix-final-devtools
import { alignNodeToPixelGrid } from '@dockflow/plugin-vector/functions/illustrator/align-node-to-pixel-grid';
import { animatedZoomSteps } from '@dockflow/plugin-vector/functions/illustrator/animated-zoom-steps';
import { applyPerspectivePreset } from '@dockflow/plugin-vector/functions/illustrator/apply-perspective-preset';
import { definePerspectiveGrid } from '@dockflow/plugin-vector/functions/illustrator/define-perspective-grid';
import { gridLines } from '@dockflow/plugin-vector/functions/illustrator/grid-lines';
import { guideFromRuler } from '@dockflow/plugin-vector/functions/illustrator/guide-from-ruler';
import { guidesFromSelection } from '@dockflow/plugin-vector/functions/illustrator/guides-from-selection';
import { infoReadout } from '@dockflow/plugin-vector/functions/illustrator/info-readout';
import {
  createDocument,
  nodeBounds,
  normalizeDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveInPlane } from '@dockflow/plugin-vector/functions/illustrator/move-in-plane';
import { movePerspectiveHandle } from '@dockflow/plugin-vector/functions/illustrator/move-perspective-handle';
import { navigatorCentre } from '@dockflow/plugin-vector/functions/illustrator/navigator-centre';
import { navigatorGeometry } from '@dockflow/plugin-vector/functions/illustrator/navigator-geometry';
<<<<<<< HEAD
import { panView } from '@dockflow/plugin-vector/functions/illustrator/pan-view';
=======
>>>>>>> origin/agent/fix-final-devtools
import { previewStatus } from '@dockflow/plugin-vector/functions/illustrator/preview-status';
import { releaseGuides } from '@dockflow/plugin-vector/functions/illustrator/release-guides';
import { rotateViewPoint } from '@dockflow/plugin-vector/functions/illustrator/rotate-view-point';
import { rulerOrigin } from '@dockflow/plugin-vector/functions/illustrator/ruler-origin';
<<<<<<< HEAD
import { rulerTicks } from '@dockflow/plugin-vector/functions/illustrator/ruler-ticks';
=======
>>>>>>> origin/agent/fix-final-devtools
import { savePerspectivePreset } from '@dockflow/plugin-vector/functions/illustrator/save-perspective-preset';
import { scrubbyZoom } from '@dockflow/plugin-vector/functions/illustrator/scrubby-zoom';
import { snapToPixel } from '@dockflow/plugin-vector/functions/illustrator/snap-to-pixel';
import { zoomAtPoint } from '@dockflow/plugin-vector/functions/illustrator/zoom-at-point';
import { zoomMarquee } from '@dockflow/plugin-vector/functions/illustrator/zoom-marquee';
<<<<<<< HEAD
=======
import { rulerTicks } from '../../../packages/client/src/lib/ruler-ticks';
>>>>>>> origin/agent/fix-final-devtools

const rect = (id: string, x: number, y: number, w = 100, h = 80) => ({
  kind: 'shape' as const,
  shape: 'rect' as const,
  id,
  name: id,
  x,
  y,
  width: w,
  height: h,
  appearance: {
    items: [
      {
        id: `${id}-fill`,
        kind: 'fill' as const,
        paint: { type: 'solid' as const, color: '#e03131' },
        opacity: 1,
        blendMode: 'normal' as const,
        visible: true,
      },
    ],
    opacity: 1,
  },
  visible: true,
  locked: false,
});

describe('view system (§18)', () => {
  test('ruler ticks label from origin in units, minor ticks unlabelled', () => {
    const ticks = rulerTicks(0, 200, 'pt', 0, 1);
    const majors = ticks.filter((t) => t.major);
    expect(majors.length).toBeGreaterThan(1);
    expect(majors[0]!.label).toBe('0');
    expect(ticks.some((t) => !t.major && t.label === '')).toBe(true);
    const mm = rulerTicks(0, 72, 'mm', 0, 2);
    expect(mm.filter((t) => t.major).at(-1)?.label).toBe('20');
    expect(rulerTicks(Number.NaN, 100, 'pt', 0, 1).every((t) => Number.isFinite(t.position))).toBe(
      true,
    );
  });

  test('ruler origin switches global vs artboard', () => {
    const doc = createDocument('t');
    doc.viewPrefs.rulerOrigin = { x: 10, y: 20 };
    expect(rulerOrigin(doc)).toEqual({ x: 10, y: 20 });
    doc.viewPrefs.globalRulers = false;
    expect(rulerOrigin(doc)).toEqual({ x: doc.artboards[0]!.x, y: doc.artboards[0]!.y });
  });

  test('grid lines honour spacing/subdivisions and cap junk', () => {
    const lines = gridLines({ x: 0, y: 0, width: 72, height: 72 }, 36, 4);
    expect(lines.filter((l) => l.orientation === 'vertical').length).toBe(9);
    expect(lines.filter((l) => l.major).length).toBe(6);
    expect(gridLines({ x: 0, y: 0, width: 10, height: 10 }, 0, 0).length).toBeGreaterThan(0);
  });

  test('guides make/release/lock + drag from ruler', () => {
    const doc = createDocument('t');
    doc.nodes = [rect('a', 10, 20), rect('b', 210, 220)];
    const guides = guidesFromSelection(doc, ['a', 'b']);
    expect(guides.length).toBe(6);
    const vertical = guides.filter((g) => g.orientation === 'vertical').map((g) => g.position);
    expect(vertical[0]).toBeCloseTo(10, 5);
    expect(vertical[1]).toBeCloseTo(160, 5);
    expect(vertical[2]).toBeCloseTo(310, 5);
    const withGuides = { ...doc, guides };
    const released = releaseGuides(withGuides);
    expect(released.guides.length).toBe(0);
    expect(released.nodes.length).toBe(doc.nodes.length + 6);
    const locked = releaseGuides({
      ...withGuides,
      viewPrefs: { ...doc.viewPrefs, guidesLocked: true },
    });
    expect(locked.guides.length).toBe(6);
    const dropped = guideFromRuler('vertical', 140, { scale: 2, offsetX: 40, offsetY: 0 });
    expect(dropped.position).toBe(50);
  });

  test('pixel snap + align node to pixel grid', () => {
    expect(snapToPixel(10.6)).toBe(11);
    expect(snapToPixel(Number.NaN)).toBe(0);
    const aligned = alignNodeToPixelGrid(rect('a', 10.4, 20.6));
    const bounds = nodeBounds(aligned);
    expect(bounds.x).toBeCloseTo(10, 5);
    expect(bounds.y).toBeCloseTo(21, 5);
  });

  test('zoom at point keeps anchor, marquee fits, scrubby/animated/pan', () => {
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const zoomed = zoomAtPoint(view, { x: 100, y: 50 }, 2);
    expect(zoomed.scale).toBe(2);
    expect((100 - zoomed.offsetX) / zoomed.scale).toBe(100);
    const marquee = zoomMarquee(
      view,
      { x: 0, y: 0, width: 200, height: 100 },
      { width: 400, height: 400 },
    );
    expect(marquee.scale).toBe(2);
    expect(scrubbyZoom(view, { x: 0, y: 0 }, 240).scale).toBeCloseTo(Math.E, 5);
    const steps = animatedZoomSteps(view, zoomed, 4);
    expect(steps.length).toBe(4);
    expect(steps.at(-1)?.scale).toBe(2);
    expect(panView(view, 5, -3)).toEqual({ scale: 1, offsetX: 5, offsetY: -3 });
  });

  test('rotation + navigator geometry/centre', () => {
    const rotated = rotateViewPoint({ x: 110, y: 100 }, { x: 100, y: 100 }, 90);
    expect(rotated.x).toBeCloseTo(100, 5);
    expect(rotated.y).toBeCloseTo(110, 5);
    const bounds = { x: 0, y: 0, width: 800, height: 600 };
    const view = { scale: 1, offsetX: 0, offsetY: 0 };
    const geo = navigatorGeometry(
      bounds,
      view,
      { width: 400, height: 300 },
      { width: 160, height: 120 },
    );
    expect(geo.scale).toBeCloseTo(0.2, 5);
    expect(geo.viewRect.width).toBeCloseTo(80, 5);
    const centred = navigatorCentre(bounds, { x: 80, y: 60 }, geo, view, {
      width: 400,
      height: 300,
    });
    expect(centred.offsetX).toBe(-200);
    expect(centred.offsetY).toBe(-150);
  });

  test('preview status fallback + info readout colour under cursor', () => {
    expect(previewStatus('gpu', true).effective).toBe('webgpu');
    expect(previewStatus('gpu', false).effective).toBe('canvas2d');
    expect(previewStatus('outline', true).effective).toBe('outline');
    const doc = createDocument('t');
    doc.nodes = [rect('a', 0, 0), rect('b', 50, 40)];
    const info = infoReadout(doc, { x: 60, y: 50 }, ['a']);
    expect(info.colourNodeName).toBe('b');
    expect(info.colourUnderCursor).toBe('#e03131');
    expect(info.selectionLabel).toContain('100');
    expect(infoReadout(doc, null, []).cursorLabel).toContain('—');
  });

  test('perspective define clamps, presets save/apply, handle locks', () => {
    const doc = createDocument('t');
    const defined = definePerspectiveGrid(doc.perspective, {
      spacing: 0,
      opacity: 5,
      viewingAngle: 999,
    });
    expect(defined.spacing).toBe(4);
    expect(defined.opacity).toBe(1);
    expect(defined.viewingAngle).toBe(179);
    const saved = savePerspectivePreset(doc, 'My grid');
    expect(saved.perspectivePresets?.length).toBe(1);
    const changed = { ...saved, perspective: { ...saved.perspective, spacing: 99 } };
    const applied = applyPerspectivePreset(changed, saved.perspectivePresets![0]!.id ?? '');
    expect(applied.perspective.spacing).toBe(doc.perspective.spacing);
    const lockedGrid = { ...doc.perspective, locked: true };
    expect(movePerspectiveHandle(lockedGrid, 'left', { x: 0, y: 0 })).toBe(lockedGrid);
    const station = { ...doc.perspective, lockStationPoint: true };
    expect(movePerspectiveHandle(station, 'horizon', { x: 0, y: 500 }).horizonY).toBe(
      station.horizonY,
    );
    const slid = movePerspectiveHandle(station, 'left', { x: -200, y: 999 });
    expect(slid.vanishingLeft).toEqual({ x: -200, y: station.vanishingLeft.y });
    const horizon = movePerspectiveHandle(doc.perspective, 'horizon', { x: 0, y: 400 });
    expect(horizon.horizonY).toBe(400);
    expect(horizon.vanishingLeft.y).toBe(doc.perspective.vanishingLeft.y + 100);
  });

  test('in-plane move translates along plane axes, scale grows', () => {
    const doc = createDocument('t');
    const node = rect('a', 300, 250, 50, 50);
    const board = doc.artboards[0]!;
    const moved = moveInPlane(node, doc.perspective, 'left', board, 0.1, 0);
    expect(nodeBounds(moved).x).not.toBe(nodeBounds(node).x);
    const path = {
      kind: 'path' as const,
      id: 'p',
      name: 'p',
      subpaths: [
        {
          closed: true,
          anchors: [
            { point: { x: 0, y: 0 } },
            { point: { x: 10, y: 0 } },
            { point: { x: 10, y: 10 } },
          ],
        },
      ],
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    const scaled = moveInPlane(path, doc.perspective, 'left', board, 0, 0, 2);
    expect(nodeBounds(scaled).width).toBeCloseTo(20, 5);
  });

  test('old documents normalize with new view prefs defaulted', () => {
    const doc = normalizeDocument({ name: 'old', viewPrefs: { rulers: true } });
    expect(doc.viewPrefs.rulers).toBe(true);
    expect(doc.viewPrefs.previewMode).toBe('gpu');
    expect(doc.viewPrefs.gridColor).toBe('#adb5bd');
  });
});
