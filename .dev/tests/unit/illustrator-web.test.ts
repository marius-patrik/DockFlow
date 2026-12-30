import { describe, expect, test } from 'bun:test';
<<<<<<< HEAD
=======
import { findShortcutConflicts } from '@dockflow/plugin-document/functions/find-shortcut-conflicts';
>>>>>>> origin/agent/fix-final-devtools
import { announcementText } from '@dockflow/plugin-vector/functions/illustrator/announcement-text';
import { defaultThreeDParams } from '@dockflow/plugin-vector/functions/illustrator/default-three-d-params';
import { defaultEffect } from '@dockflow/plugin-vector/functions/illustrator/effect-catalog';
import {
  evaluateDocument,
  expandAppearance,
} from '@dockflow/plugin-vector/functions/illustrator/evaluate';
import { evaluateThreeD } from '@dockflow/plugin-vector/functions/illustrator/evaluate-three-d';
import { exportShortcutSet } from '@dockflow/plugin-vector/functions/illustrator/export-shortcut-set';
<<<<<<< HEAD
import { findShortcutConflicts } from '@dockflow/plugin-vector/functions/illustrator/find-shortcut-conflicts';
=======
>>>>>>> origin/agent/fix-final-devtools
import { importShortcutSet } from '@dockflow/plugin-vector/functions/illustrator/import-shortcut-set';
import {
  createDocument,
  defaultAppearance,
  type LiveEffect,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { normalizeThreeDParams } from '@dockflow/plugin-vector/functions/illustrator/normalize-three-d-params';
import { normalizeVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/normalize-vector-preferences';
import { propertiesSectionsFor } from '@dockflow/plugin-vector/functions/illustrator/properties-sections-for';
import { rebindShortcut } from '@dockflow/plugin-vector/functions/illustrator/rebind-shortcut';
import { saveCustomWorkspace } from '@dockflow/plugin-vector/functions/illustrator/save-custom-workspace';
import { shadeColor } from '@dockflow/plugin-vector/functions/illustrator/shade-color';
import { shouldSuppressSingleKey } from '@dockflow/plugin-vector/functions/illustrator/should-suppress-single-key';
import { exportSvg } from '@dockflow/plugin-vector/functions/illustrator/svg';
import { THREE_D_POSITION_PRESETS } from '@dockflow/plugin-vector/functions/illustrator/three-d';
import {
  accessibilityTree,
  animatedSvgMarkup,
  collectAsset,
  exportFilename,
  iconPresetRows,
  imageMapHtml,
  optimizeSvg,
  planArtboardExports,
  planAssetExports,
  quantizePalette,
  resolveExportSize,
  setObjectWebAttributes,
  simulateColourVision,
  slicesFromGuides,
  slicesFromSelection,
  textContrastReport,
} from '@dockflow/plugin-vector/functions/illustrator/web-export';
import {
  DEFAULT_SHORTCUTS,
  WORKSPACE_PRESETS,
} from '@dockflow/plugin-vector/functions/illustrator/workspace';

const rect = [
  {
    closed: true,
    anchors: [
      { point: { x: 0, y: 0 } },
      { point: { x: 100, y: 0 } },
      { point: { x: 100, y: 80 } },
      { point: { x: 0, y: 80 } },
    ],
  },
];

function docWithShape(): VectorDocument {
  const doc = createDocument('Web');
  doc.nodes = [
    {
      kind: 'shape',
      id: 'n1',
      name: 'Hero Banner',
      shape: 'rect',
      x: 10,
      y: 10,
      width: 100,
      height: 50,
      appearance: defaultAppearance(),
      visible: true,
      locked: false,
    },
  ];
  return doc;
}

describe('illustrator 3D effects (slice 9)', () => {
  test('extrude produces front/bevel/side/back faces, painter sorted', () => {
    const effect = {
      ...defaultEffect('3d-extrude'),
      bevelHeight: 8,
      bevelShape: 'round',
    } as Extract<LiveEffect, { kind: '3d-extrude' }>;
    const faces = evaluateThreeD(rect, effect);
    const roles = new Set(faces.map((f) => f.role));
    expect(roles.has('front')).toBe(true);
    expect(roles.has('bevel')).toBe(true);
    expect(roles.has('side')).toBe(true);
    expect(roles.has('back')).toBe(true);
    for (let i = 1; i < faces.length; i++) {
      expect(faces[i]!.depth).toBeGreaterThanOrEqual(faces[i - 1]!.depth);
    }
  });

  test('revolve sweep, inflate rings, rotate plane, presets, clamping', () => {
    const revolve = evaluateThreeD(rect, defaultEffect('3d-revolve') as never);
    expect(revolve.length).toBe(192);
    const half = evaluateThreeD(rect, {
      ...defaultEffect('3d-revolve'),
      revolveAngle: 180,
    } as never);
    expect(half.some((f) => f.role === 'front')).toBe(true);
    const inflate = evaluateThreeD(rect, defaultEffect('3d-inflate') as never);
    expect(inflate.some((f) => f.role === 'front')).toBe(true);
    const rotate = evaluateThreeD(rect, defaultEffect('3d-rotate') as never);
    expect(rotate.length).toBe(1);
    expect(THREE_D_POSITION_PRESETS.isometric!.rotationY).toBe(-45);
    expect(normalizeThreeDParams({ depth: 99999, volume: -5 }).depth).toBe(2000);
    expect(normalizeThreeDParams({ volume: -5 }).volume).toBe(0);
    expect(shadeColor('#ffffff', 0.5)).toBe('#808080');
    expect(defaultThreeDParams().surface).toBe('diffuse');
  });

  test('3D evaluates through the document form and expands (bakes)', () => {
    const doc = docWithShape();
    doc.nodes[0]!.appearance.effects = [defaultEffect('3d-extrude')];
    const evaluated = evaluateDocument(doc);
    expect(evaluated.length).toBe(6);
    const expanded = expandAppearance(doc, ['n1']);
    expect(expanded.nodes.length).toBeGreaterThan(1);
    expect(expanded.nodes.every((n) => !(n.appearance.effects ?? []).length)).toBe(true);
  });

  test('wireframe + map art symbol on front face', () => {
    const doc = docWithShape();
    doc.nodes[0]!.appearance.effects = [
      { ...defaultEffect('3d-extrude'), mapArtSymbolId: 'symbol-star' } as LiveEffect,
    ];
    const evaluated = evaluateDocument(doc);
    // Faces plus mapped symbol artwork.
    expect(evaluated.length).toBe(7);
  });
});

describe('illustrator web export (slice 9)', () => {
  test('export sizes: scale/width/height/fit + suffix naming templates', () => {
    const source = { width: 200, height: 100 };
    expect(
      resolveExportSize(source, { format: 'png', scaleMode: 'scale', scale: 2, suffix: '@2x' }),
    ).toEqual({ width: 400, height: 200, scale: 2 });
    expect(
      resolveExportSize(source, {
        format: 'png',
        scaleMode: 'width',
        scale: 1,
        width: 50,
        suffix: '',
      }).height,
    ).toBe(25);
    expect(
      resolveExportSize(source, {
        format: 'png',
        scaleMode: 'fit',
        scale: 1,
        width: 100,
        height: 100,
        suffix: '',
      }),
    ).toEqual({ width: 100, height: 50, scale: 0.5 });
    expect(
      exportFilename(
        '{artboard}-{format}',
        { artboard: 'Hero Banner', format: 'png' },
        { format: 'png', scaleMode: 'scale', scale: 2, suffix: '@2x' },
      ),
    ).toBe('Hero-Banner-png@2x.png');
  });

  test('artboard + asset plans, icon presets, collect asset', () => {
    const doc = collectAsset(docWithShape(), ['n1'], 'Hero');
    expect(doc.assets.length).toBe(1);
    const artboardPlans = planArtboardExports(doc, {});
    expect(artboardPlans.map((p) => p.filename)).toContain('Artboard-1@2x.png');
    const assetPlans = planAssetExports(doc, doc.assets);
    expect(assetPlans[0]!.width).toBeCloseTo(100, 5);
    expect(iconPresetRows('favicon').map((r) => r.width)).toContain(512);
    expect(iconPresetRows('app-icon').map((r) => r.width)).toContain(1024);
  });

  test('slices from selection/guides + image map areas', () => {
    const doc = docWithShape();
    doc.guides = [
      { id: 'g1', orientation: 'vertical', position: 400 },
      { id: 'g2', orientation: 'horizontal', position: 300 },
    ];
    expect(slicesFromSelection(doc, ['n1'])[0]!.width).toBeCloseTo(100, 5);
    expect(slicesFromGuides(doc).length).toBe(4);
    const withSlice = {
      ...doc,
      slices: [
        {
          id: 's1',
          name: 'Top',
          x: 0,
          y: 0,
          width: 200,
          height: 100,
          type: 'image' as const,
          url: 'https://example.com',
          altText: 'Top',
        },
      ],
    };
    const html = imageMapHtml(withSlice, 'hero.png');
    expect(html).toContain('<area shape="rect"');
    expect(html).toContain('usemap=');
  });

  test('palettes, svg options, animated svg', () => {
    const { palette, mapping } = quantizePalette(
      ['#ff0000', '#fe0101', '#00ff00', '#0000ff'],
      2,
      'perceptual',
    );
    expect(palette.length).toBe(2);
    expect(Object.keys(mapping).length).toBe(4);
    expect(quantizePalette(['#ff0000'], 8, 'web').palette).toEqual(['#ff0000']);
    const svg = exportSvg(docWithShape());
    const optimized = optimizeSvg(svg, {
      decimals: 1,
      minify: true,
      responsive: true,
      cssMode: 'style-element',
      fontMode: 'system',
      embedImages: true,
    });
    expect(optimized.split('\n')).toHaveLength(1);
    expect(optimized).toContain('<style>');
    expect(animatedSvgMarkup(svg, 'pulse')).toContain('@keyframes dockflow-anim');
  });

  test('alt/hyperlink/decorative in SVG, a11y tree, vision, contrast', () => {
    let doc = setObjectWebAttributes(docWithShape(), 'n1', {
      altText: 'Hero image',
      hyperlink: 'https://example.com',
    });
    const svg = exportSvg(doc);
    expect(svg).toContain('<a href="https://example.com"');
    expect(svg).toContain('<title>Hero image</title>');
    expect(svg).toContain('id="hero-banner"');
    doc = setObjectWebAttributes(doc, 'n1', { decorative: true });
    expect(exportSvg(doc)).toContain('aria-hidden="true"');
    const tree = accessibilityTree(doc);
    expect(tree[0]!.role).toBe('figure');
    expect(tree.some((n) => n.decorative)).toBe(true);
    expect(simulateColourVision('#ff0000', 'achromatopsia')).toBe('#4c4c4c');
    const report = textContrastReport([
      { label: 'body', foreground: '#000000', background: '#ffffff' },
    ]);
    expect(report[0]!.ratio).toBeCloseTo(21, 0);
    expect(report[0]!.passesAAA).toBe(true);
  });
});

describe('illustrator workspace (slice 9)', () => {
  test('presets, custom workspace, shortcuts, preferences', () => {
    expect(WORKSPACE_PRESETS.map((w) => w.id)).toContain('printing-proofing');
    const custom = saveCustomWorkspace([], WORKSPACE_PRESETS[0]!, 'Mine', DEFAULT_SHORTCUTS, []);
    expect(custom[0]!.label).toBe('Mine');
    expect(findShortcutConflicts(DEFAULT_SHORTCUTS)).toEqual([]);
    const rebound = rebindShortcut(DEFAULT_SHORTCUTS, 'tool.selection', 'a');
    expect(rebound.conflicts.length).toBe(1);
    const roundTrip = importShortcutSet(exportShortcutSet(rebound.shortcuts));
    expect(roundTrip['tool.selection']).toBe('a');
    expect(shouldSuppressSingleKey({ tagName: 'INPUT' })).toBe(true);
    expect(shouldSuppressSingleKey({ tagName: 'DIV' })).toBe(false);
    const prefs = normalizeVectorPreferences({ general: { keyboardIncrement: 5 } });
    expect(prefs.general.keyboardIncrement).toBe(5);
    expect(prefs.units.general).toBe('pt');
    expect(propertiesSectionsFor(null)).toContain('document');
    expect(announcementText({ type: 'tool', label: 'Pen' })).toBe('Pen tool');
  });
});
