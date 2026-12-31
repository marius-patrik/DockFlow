import { describe, expect, test } from 'bun:test';
import { applyLayerComp } from '@dockflow/plugin-vector/functions/illustrator/apply-layer-comp';
import { arrangeNode } from '@dockflow/plugin-vector/functions/illustrator/arrange-node';
import { artboardGuides } from '@dockflow/plugin-vector/functions/illustrator/artboard-guides';
import { captureLayerComp } from '@dockflow/plugin-vector/functions/illustrator/capture-layer-comp';
import { collectInNewLayer } from '@dockflow/plugin-vector/functions/illustrator/collect-in-new-layer';
import { convertRectangleToArtboard } from '@dockflow/plugin-vector/functions/illustrator/convert-rectangle-to-artboard';
import { createArtboard } from '@dockflow/plugin-vector/functions/illustrator/create-artboard';
import { createLayer } from '@dockflow/plugin-vector/functions/illustrator/create-layer';
import { deleteArtboard } from '@dockflow/plugin-vector/functions/illustrator/delete-artboard';
import { duplicateArtboard } from '@dockflow/plugin-vector/functions/illustrator/duplicate-artboard';
import { effectiveLayerState } from '@dockflow/plugin-vector/functions/illustrator/effective-layer-state';
import { evaluateDocument } from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { fitArtboardToArtwork } from '@dockflow/plugin-vector/functions/illustrator/fit-artboard-to-artwork';
import { groupNodes } from '@dockflow/plugin-vector/functions/illustrator/group-nodes';
import { isolateLayerVisibility } from '@dockflow/plugin-vector/functions/illustrator/isolate-layer-visibility';
import { layerNodes } from '@dockflow/plugin-vector/functions/illustrator/layer-nodes';
import { mergeLayers } from '@dockflow/plugin-vector/functions/illustrator/merge-layers';
import {
  createDocument,
  defaultAppearance,
  newId,
  normalizeDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveArtboard } from '@dockflow/plugin-vector/functions/illustrator/move-artboard';
import { parseArtboardRange } from '@dockflow/plugin-vector/functions/illustrator/parse-artboard-range';
import { pasteNodes } from '@dockflow/plugin-vector/functions/illustrator/paste-nodes';
import { pasteOnAllArtboards } from '@dockflow/plugin-vector/functions/illustrator/paste-on-all-artboards';
import { rearrangeArtboards } from '@dockflow/plugin-vector/functions/illustrator/rearrange-artboards';
import { releaseArtboardsToRectangles } from '@dockflow/plugin-vector/functions/illustrator/release-artboards-to-rectangles';
import { releaseToLayers } from '@dockflow/plugin-vector/functions/illustrator/release-to-layers';
import { snapArtboard } from '@dockflow/plugin-vector/functions/illustrator/snap-artboard';
import { exportSvg, importSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { ungroupNode } from '@dockflow/plugin-vector/functions/illustrator/ungroup-node';
import { updateArtboard } from '@dockflow/plugin-vector/functions/illustrator/update-artboard';
import { updateLayer } from '@dockflow/plugin-vector/functions/illustrator/update-layer';
import { visibleArtboards } from '@dockflow/plugin-vector/functions/illustrator/visible-artboards';
import { zoomToFit } from '@dockflow/plugin-vector/functions/illustrator/zoom-to-fit';

const rect = (name: string, x: number, y: number, layerId?: string): VectorNode => ({
  kind: 'shape',
  id: newId('shape'),
  name,
  shape: 'rect',
  x,
  y,
  width: 50,
  height: 40,
  appearance: defaultAppearance(),
  visible: true,
  locked: false,
  layerId,
});
const base = () => {
  const doc = createDocument();
  doc.nodes = [rect('A', 10, 10, doc.activeLayerId), rect('B', 100, 10, doc.activeLayerId)];
  return doc;
};

describe('artboards (§2)', () => {
  test('presets, drag rect, duplicate with artwork, delete choices', () => {
    let doc = createArtboard(base(), { preset: 'A4' });
    expect(doc.artboards).toHaveLength(2);
    expect(doc.artboards[1]!.width).toBe(595);
    doc = createArtboard(doc, { rect: { x: 2000, y: 0, width: -300, height: 200 } });
    expect(doc.artboards[2]).toMatchObject({ x: 1700, width: 300, height: 200 });
    const dup = duplicateArtboard(base(), base().artboards[0]!.id, { copyArtwork: true });
    expect(dup.artboards).toHaveLength(2);
    expect(dup.nodes).toHaveLength(4);
    expect(dup.nodes[2]!.id).not.toBe(dup.nodes[0]!.id);
    const kept = deleteArtboard(dup, dup.artboards[0]!.id);
    expect(kept.nodes).toHaveLength(4);
    const gone = deleteArtboard(dup, dup.artboards[0]!.id, { deleteArtwork: true });
    expect(gone.nodes).toHaveLength(2);
    expect(deleteArtboard(base(), base().artboards[0]!.id).artboards).toHaveLength(1);
  });
  test('options reference point + constrain, move with/without artwork', () => {
    const doc = base();
    const resized = updateArtboard(doc, doc.artboards[0]!.id, {
      width: 400,
      referencePoint: 4,
      constrainProportions: true,
    });
    expect(resized.artboards[0]).toMatchObject({ x: 200, y: 150, width: 400, height: 300 });
    const moved = moveArtboard(doc, doc.artboards[0]!.id, 100, 50, true);
    expect(moved.nodes[0]).toMatchObject({ x: 110, y: 60 });
    const boardOnly = moveArtboard(doc, doc.artboards[0]!.id, 100, 50, false);
    expect(boardOnly.nodes[0]).toMatchObject({ x: 10, y: 10 });
  });
  test('rearrange, fit, convert/release, range, paste on all, snap, zoom', () => {
    let doc = createArtboard(base(), { preset: 'A5' });
    doc = createArtboard(doc, { preset: 'A5' });
    const arranged = rearrangeArtboards(doc, { columns: 2, spacing: 20 });
    expect(arranged.artboards[1]!.x).toBe(820);
    expect(arranged.artboards[2]!.y).toBe(620);
    const fitted = fitArtboardToArtwork(base(), base().artboards[0]!.id);
    expect(fitted.artboards[0]).toMatchObject({ x: 10, y: 10, width: 140, height: 40 });
    const converted = convertRectangleToArtboard(base(), base().nodes[0]!.id);
    // node ids differ per base() call; use same doc instead
    const same = base();
    const conv = convertRectangleToArtboard(same, same.nodes[0]!.id);
    expect(conv.artboards).toHaveLength(2);
    expect(conv.nodes).toHaveLength(1);
    expect(converted.artboards.length).toBeGreaterThanOrEqual(1);
    const released = releaseArtboardsToRectangles(doc);
    expect(released.artboards).toHaveLength(1);
    expect(released.nodes.filter((n) => n.name.startsWith('Artboard'))).toHaveLength(3);
    expect(parseArtboardRange('1, 3-5, 9', 6)).toEqual([0, 2, 3, 4]);
    expect(parseArtboardRange('all', 3)).toEqual([0, 1, 2]);
    const pasted = pasteOnAllArtboards(doc, [doc.nodes[0]!.id]);
    expect(pasted.nodes).toHaveLength(4);
    expect(
      snapArtboard({ x: 803, y: 0, width: 100, height: 100 }, [
        { x: 0, y: 0, width: 800, height: 600 },
      ]).x,
    ).toBe(800);
    expect(
      zoomToFit({ x: 0, y: 0, width: 800, height: 600 }, { width: 880, height: 680 }).scale,
    ).toBeCloseTo(1);
    expect(visibleArtboards(doc, { x: 0, y: 0, width: 900, height: 700 })).toHaveLength(2);
    const guides = artboardGuides(
      { ...base(), bleed: { top: 9, right: 9, bottom: 9, left: 9 } },
      base().artboards[0]!,
    );
    expect(guides.bleed.width).toBe(818);
    expect(guides.titleSafe.width).toBe(720);
  });
});

describe('layers (§13)', () => {
  test('create/sublayer/template, effective state, isolate, merge/flatten', () => {
    let doc = createLayer(base(), { name: 'Ink' });
    const ink = doc.activeLayerId;
    doc = { ...doc, nodes: doc.nodes.map((n, i) => (i === 0 ? { ...n, layerId: ink } : n)) };
    doc = createLayer(doc, { parentId: ink, name: 'Detail' });
    expect(doc.layers.find((l) => l.name === 'Detail')?.parentId).toBe(ink);
    doc = updateLayer(doc, ink, { visible: false });
    expect(effectiveLayerState(doc, doc.layers.find((l) => l.name === 'Detail')?.id).visible).toBe(
      false,
    );
    const isolated = isolateLayerVisibility(base(), base().activeLayerId);
    expect(isolated.layers[0]!.visible).toBe(true);
    const merged = mergeLayers(
      doc,
      doc.layers.map((l) => l.id),
    );
    expect(merged.layers).toHaveLength(1);
    expect(layerNodes(merged, merged.layers[0]!.id)).toHaveLength(2);
    const template = createLayer(base(), { template: true });
    expect(effectiveLayerState(template, template.activeLayerId)).toMatchObject({
      locked: true,
      print: false,
      template: true,
    });
  });
  test('release sequence/build, collect, group/ungroup, arrange, comps, paste remembers', () => {
    const doc = base();
    const sequence = releaseToLayers(doc, doc.activeLayerId, 'sequence');
    expect(sequence.layers).toHaveLength(3);
    expect(sequence.nodes).toHaveLength(2);
    const build = releaseToLayers(doc, doc.activeLayerId, 'build');
    expect(build.nodes).toHaveLength(3);
    const collected = collectInNewLayer(doc, [doc.nodes[0]!.id]);
    expect(layerNodes(collected, collected.activeLayerId)).toHaveLength(1);
    const grouped = groupNodes(
      doc,
      doc.nodes.map((n) => n.id),
    );
    expect(grouped.nodes[0]!.kind).toBe('group');
    expect(ungroupNode(grouped, grouped.nodes[0]!.id).nodes).toHaveLength(2);
    expect(arrangeNode(doc, doc.nodes[0]!.id, 'front').nodes[1]!.name).toBe('A');
    let comp = captureLayerComp(doc, 'Shown');
    comp = updateLayer(comp, comp.activeLayerId, { visible: false });
    comp = applyLayerComp(comp, comp.layerComps[0]!.id);
    expect(comp.layers[0]!.visible).toBe(true);
    const source = createLayer(base(), { name: 'Imported' });
    const target = { ...base(), pasteRemembersLayers: true };
    const pasted = pasteNodes(target, source.nodes, source.layers);
    expect(pasted.document.layers.some((l) => l.name === 'Imported')).toBe(true);
    expect(pasted.nodeIds).toHaveLength(2);
  });
  test('evaluation honours hidden/template/outline layers; SVG round-trips structure', () => {
    let doc = base();
    doc = updateLayer(doc, doc.activeLayerId, { visible: false });
    expect(evaluateDocument(doc)).toHaveLength(0);
    doc = updateLayer(base(), base().activeLayerId, { template: true, dimImages: 50 });
    expect(evaluateDocument(doc)[0]!.node.appearance.opacity).toBeCloseTo(0.5);
    expect(evaluateDocument(doc, { forPrint: true })).toHaveLength(0);
    const outline = updateLayer(base(), base().activeLayerId, { outline: true, color: '#e03131' });
    const evaluated = evaluateDocument(outline);
    expect(evaluated[0]!.node.appearance.items).toHaveLength(1);
    expect(evaluated[0]!.node.appearance.items[0]!.kind).toBe('stroke');
    let structured = createArtboard(base(), { preset: 'A4' });
    structured = createLayer(structured, { name: 'Ink' });
    const roundTrip = importSvg(exportSvg(structured));
    expect(roundTrip.artboards).toHaveLength(2);
    expect(roundTrip.layers.some((l) => l.name === 'Ink')).toBe(true);
    expect(normalizeDocument(structured).layers).toHaveLength(2);
    expect(normalizeDocument({ nodes: [] }).layers).toHaveLength(1);
  });
});
