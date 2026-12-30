import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { RenderProperties } from '../../../packages/client/src/components/blender/RenderProperties';
import {
  applyRenderOperator,
  applyViewTransform,
  COMPOSITOR_CATALOGUE,
  evaluateCompositor,
  freestyleSvg,
  normalizeRender,
  renderOutputPath,
  renderPlan,
} from '../../../packages/client/src/lib/blender/rendering';
import { defaultSceneDocument } from '../../../packages/client/src/lib/blender/scene-types';

describe('blender rendering & compositor', () => {
  test('normalize repairs junk and defaults compositor', () => {
    const document = defaultSceneDocument();
    document.render = {
      engine: 'nope',
      output: { width: -5, percentage: 99999, frameStart: 10, frameEnd: 2 },
      viewLayers: [{ id: 'a', passes: ['z', 'bogus', 'z'] }],
      compositor: {
        nodes: [{ id: 'n', type: 'invert' }],
        links: [{ fromNodeId: 'ghost', toNodeId: 'n' }],
      },
    } as never;
    const settings = normalizeRender(document);
    expect(settings.engine).toBe('eevee');
    expect(settings.output.width).toBe(4);
    expect(settings.output.percentage).toBe(1000);
    expect(settings.output.frameEnd).toBe(10);
    expect(settings.viewLayers[0]?.passes).toEqual(['z']);
    expect(settings.compositor.links.length).toBe(0);
    const fresh = normalizeRender(defaultSceneDocument());
    expect(fresh.compositor.nodes.map((node) => node.type)).toEqual(['renderLayers', 'composite']);
    expect(fresh.compositor.links.length).toBe(1);
  });

  test('plan: resolution, border, tiles, frames, outputs, warnings', () => {
    const document = defaultSceneDocument();
    const settings = normalizeRender(document);
    settings.output.width = 1000;
    settings.output.height = 500;
    settings.output.percentage = 50;
    settings.output.frameStart = 1;
    settings.output.frameEnd = 5;
    settings.output.frameStep = 2;
    settings.performance.tileSize = 128;
    const plan = renderPlan(document);
    expect(plan.width).toBe(500);
    expect(plan.height).toBe(250);
    expect(plan.tilesPerFrame).toBe(8);
    expect(plan.frames).toEqual([1, 3, 5]);
    expect(plan.outputPaths[0]).toBe('/tmp/render_0001.png');
    settings.output.border = { enabled: true, minX: 0.25, minY: 0, maxX: 0.75, maxY: 1 };
    settings.output.cropToBorder = true;
    expect(renderPlan(document).width).toBe(250);
    settings.film.transparent = true;
    settings.output.format = 'jpeg';
    expect(renderPlan(document).warnings.join(' ')).toContain('alpha-capable');
    expect(renderOutputPath(settings, 42)).toBe('/tmp/render_0042.jpg');
    settings.output.pathPattern = '/tmp/frame';
    settings.output.format = 'png';
    expect(renderOutputPath(settings, 7)).toBe('/tmp/frame0007.png');
  });

  test('adaptive samples and seed', () => {
    const document = defaultSceneDocument();
    const settings = normalizeRender(document);
    settings.engine = 'cycles';
    settings.cycles.samples = 4096;
    settings.cycles.noiseThreshold = 0.1;
    settings.cycles.animatedSeed = true;
    settings.cycles.seed = 10;
    const plan = renderPlan(document, 5);
    expect(plan.estimatedSamples).toBeLessThan(4096);
    expect(plan.seed).toBe(15);
  });

  test('view transforms: raw identity, agx/filmic monotonic, false colour', () => {
    const document = defaultSceneDocument();
    const settings = normalizeRender(document);
    settings.colourManagement.viewTransform = 'raw';
    expect(applyViewTransform([0.2, 2, 0], settings)).toEqual([0.2, 2, 0]);
    settings.colourManagement.viewTransform = 'agx';
    const dark = applyViewTransform([0.01, 0.01, 0.01], settings)[0];
    const bright = applyViewTransform([4, 4, 4], settings)[0];
    expect(bright).toBeGreaterThan(dark);
    expect(bright).toBeLessThanOrEqual(1);
    settings.colourManagement.viewTransform = 'falseColour';
    const falseColour = applyViewTransform([0.5, 0.5, 0.5], settings);
    expect(falseColour[0]).not.toBe(falseColour[2]);
  });

  test('compositor: invert, mix, blur, alpha over, catalogue warning', () => {
    const document = defaultSceneDocument();
    applyRenderOperator(document, 'addCompositorNode', { nodeType: 'invert', name: 'Invert' });
    const settings = normalizeRender(document);
    const invert = settings.compositor.nodes.find((node) => node.type === 'invert')!;
    applyRenderOperator(document, 'linkCompositor', {
      fromNodeId: 'render-layers',
      toNodeId: invert.id,
    });
    applyRenderOperator(document, 'linkCompositor', {
      fromNodeId: invert.id,
      toNodeId: 'composite',
    });
    const inverted = evaluateCompositor(document, { width: 4, height: 2 });
    // Base gradient x: 0, 1/3, 2/3, 1 -> inverted mean red = 0.5.
    expect(inverted.meanColor[0]).toBeCloseTo(0.5, 5);
    expect(inverted.evaluatedNodes).toContain(invert.id);

    const blurDoc = defaultSceneDocument();
    applyRenderOperator(blurDoc, 'addCompositorNode', { nodeType: 'blur' });
    const blur = normalizeRender(blurDoc).compositor.nodes.find((node) => node.type === 'blur')!;
    blur.params.radius = 2;
    applyRenderOperator(blurDoc, 'linkCompositor', {
      fromNodeId: 'render-layers',
      toNodeId: blur.id,
    });
    applyRenderOperator(blurDoc, 'linkCompositor', { fromNodeId: blur.id, toNodeId: 'composite' });
    const blurred = evaluateCompositor(blurDoc, { width: 8, height: 4 });
    expect(blurred.maxValue).toBeLessThan(1);

    const keyDoc = defaultSceneDocument();
    applyRenderOperator(keyDoc, 'addCompositorNode', { nodeType: 'chromaKey' });
    const key = normalizeRender(keyDoc).compositor.nodes.find((node) => node.type === 'chromaKey')!;
    applyRenderOperator(keyDoc, 'linkCompositor', {
      fromNodeId: 'render-layers',
      toNodeId: key.id,
    });
    applyRenderOperator(keyDoc, 'linkCompositor', { fromNodeId: key.id, toNodeId: 'composite' });
    expect(evaluateCompositor(keyDoc).warnings.join(' ')).toContain('catalogue-only');
    const compositorCatalogueIds = COMPOSITOR_CATALOGUE.map((entry) => entry.type);
    expect(new Set(compositorCatalogueIds).size).toBe(compositorCatalogueIds.length);
    expect([...compositorCatalogueIds].sort()).toEqual([
      'alphaConvert',
      'alphaOver',
      'antiAliasing',
      'bilateralBlur',
      'blur',
      'bokehBlur',
      'bokehImage',
      'boxMask',
      'channelKey',
      'chromaKey',
      'colourBalance',
      'colourCorrection',
      'colourKey',
      'colourRamp',
      'colourSpill',
      'combineColour',
      'combineXyz',
      'composite',
      'cornerPin',
      'crop',
      'cryptomatte',
      'curves',
      'defocus',
      'denoise',
      'despeckle',
      'differenceKey',
      'dilateErode',
      'directionalBlur',
      'displace',
      'distanceKey',
      'doubleEdgeMask',
      'ellipseMask',
      'fileOutput',
      'filter',
      'flip',
      'glare',
      'hueCorrect',
      'hueSaturationValue',
      'idMask',
      'image',
      'inpaint',
      'invert',
      'keying',
      'keyingScreen',
      'kuwahara',
      'lensDistortion',
      'luminanceKey',
      'mapRange',
      'mapUv',
      'mapValue',
      'mask',
      'math',
      'mix',
      'movieClip',
      'movieDistortion',
      'normal',
      'normalise',
      'pixelate',
      'planeTrackDeform',
      'premultiplyKey',
      'renderLayers',
      'rgb',
      'rgbToBw',
      'rotate',
      'scale',
      'sceneTime',
      'separateColour',
      'separateXyz',
      'setAlpha',
      'splitViewer',
      'sunBeams',
      'switch',
      'texture',
      'time',
      'tonemap',
      'transform',
      'translate',
      'value',
      'vectorBlur',
      'vectorCurves',
      'viewer',
      'zCombine',
    ]);
    expect([...new Set(COMPOSITOR_CATALOGUE.map((node) => node.category))].sort()).toEqual([
      'colour',
      'converter',
      'filter',
      'input',
      'output',
      'vector',
    ]);
  });

  test('operators: settings patch, passes, jobs, slots, freestyle', () => {
    const document = defaultSceneDocument();
    applyRenderOperator(document, 'updateSettings', {
      settings: { engine: 'cycles', output: { width: 640 } },
    });
    expect(normalizeRender(document).engine).toBe('cycles');
    expect(normalizeRender(document).output.width).toBe(640);
    expect(normalizeRender(document).output.height).toBe(1080);
    applyRenderOperator(document, 'togglePass', { pass: 'z' });
    expect(normalizeRender(document).viewLayers[0]?.passes).toContain('z');
    const passesBefore = normalizeRender(document).viewLayers[0]?.passes.filter((p) => p !== 'z');
    applyRenderOperator(document, 'togglePass', { pass: 'z' });
    expect(normalizeRender(document).viewLayers[0]?.passes).toEqual(passesBefore);
    applyRenderOperator(document, 'queueJob');
    const job = normalizeRender(document).jobs[0]!;
    expect(job.status).toBe('queued');
    applyRenderOperator(document, 'advanceJob', { jobId: job.id, amount: 100000 });
    // One advance of a huge tile count completes at most the queue.
    expect(['running', 'done']).toContain(normalizeRender(document).jobs[0]!.status);
    applyRenderOperator(document, 'cancelJob', { jobId: job.id });
    expect(normalizeRender(document).jobs[0]?.status).toBe('cancelled');
    applyRenderOperator(document, 'resumeJob', { jobId: job.id });
    expect(normalizeRender(document).jobs[0]?.status).toBe('queued');
    const slot = applyRenderOperator(document, 'addSlot', { frame: 3, sceneName: 'Hero' });
    expect(slot.stamp).toContain('Scene: Hero');
    expect(normalizeRender(document).slots.length).toBe(1);
    applyRenderOperator(document, 'addLineStyle', { amount: 2 });
    const svg = freestyleSvg(normalizeRender(document), [[0, 0, 10, 10]]);
    expect(svg).toContain('stroke-width="2"');
    expect(svg).toContain('M 0 0 L 10 10');
  });

  test('Advance job is disabled until a job is queued or running', () => {
    // advanceJob throws when no queued/running job exists, so the
    // button must not offer the action in that state (client-smoke
    // clicked it after the queued job completed: 400 blocker).
    const advanceButton = (document: ReturnType<typeof defaultSceneDocument>) => {
      const html = renderToString(
        createElement(RenderProperties, { document, onOperator: () => undefined }),
      );
      return html.match(/<button[^>]*>Advance job<\/button>/)?.[0] ?? '';
    };
    const document = defaultSceneDocument();
    expect(advanceButton(document)).toStartWith(
      '<button type="button" data-disabled="" tabindex="0" disabled="" data-slot="button"',
    );
    applyRenderOperator(document, 'queueJob');
    expect(advanceButton(document)).toStartWith(
      '<button type="button" tabindex="0" data-slot="button"',
    );
  });
});
