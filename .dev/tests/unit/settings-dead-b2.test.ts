import { describe, expect, test } from 'bun:test';
import {
  imageCanvasCursor,
  imageChecker,
  imageClampPan,
  imageShowTooltips,
  imageUiFontScale,
  imageZoomFactor,
} from '@dockflow/plugin-image/functions/image-workspace';
import {
  vectorBrightnessFilter,
  vectorConstrainAngle,
  vectorGridInFront,
  vectorGridSpacing,
  vectorGridSubdivisions,
  vectorGuideColor,
  vectorGuideDash,
  vectorSmartGuideColor,
  vectorSmartGuidesEnabled,
} from '@dockflow/plugin-vector/functions/illustrator/preferences';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/workspace';
import {
  blenderDabPressure,
  defaultPreferences as blenderDefaults,
  blenderDragThresholdScale,
  blenderFontSize,
  blenderLineWidth,
  blenderOrbitStyle,
  blenderPixelRatio,
  blenderStudioLightIntensity,
  blenderToneExposure,
  blenderZoomToMouse,
} from '../../../packages/client/src/lib/blender/workspaces';
import { cadNewDesignDefaults } from '../../../packages/client/src/lib/cad/cad-new-design-defaults';
import { cadPixelRatio } from '../../../packages/client/src/lib/cad/cad-pixel-ratio';
import { cadThreadStandard } from '../../../packages/client/src/lib/cad/cad-thread-standard';
import { cadViewportBackground } from '../../../packages/client/src/lib/cad/cad-viewport-background';
import { cadViewportEdgeColour } from '../../../packages/client/src/lib/cad/cad-viewport-edge-colour';
import { DEFAULT_CAD_PREFERENCES } from '../../../packages/client/src/lib/cad/customisation';
import { formatCadLength } from '../../../packages/client/src/lib/cad/customisation-format-cad-length';
import { defaultVectorPreferences } from '../../../packages/client/src/lib/illustrator/default-vector-preferences';
import { vectorBrightnessFilter } from '../../../packages/client/src/lib/illustrator/vector-brightness-filter';
import { vectorConstrainAngle } from '../../../packages/client/src/lib/illustrator/vector-constrain-angle';
import { vectorGridInFront } from '../../../packages/client/src/lib/illustrator/vector-grid-in-front';
import { vectorGridSpacing } from '../../../packages/client/src/lib/illustrator/vector-grid-spacing';
import { vectorGridSubdivisions } from '../../../packages/client/src/lib/illustrator/vector-grid-subdivisions';
import { vectorGuideColor } from '../../../packages/client/src/lib/illustrator/vector-guide-color';
import { vectorGuideDash } from '../../../packages/client/src/lib/illustrator/vector-guide-dash';
import { vectorSmartGuideColor } from '../../../packages/client/src/lib/illustrator/vector-smart-guide-color';
import { vectorSmartGuidesEnabled } from '../../../packages/client/src/lib/illustrator/vector-smart-guides-enabled';
import {
  imageCanvasCursor,
  imageChecker,
  imageClampPan,
  imageShowTooltips,
  imageUiFontScale,
  imageZoomFactor,
} from '../../../packages/client/src/lib/image-workspace';
import {
  DEFAULT_PCB_PREFERENCES,
  pcbGridPositions,
} from '../../../packages/client/src/lib/kicad/customisation';

describe('settings dead keys group B batch 2', () => {
  test('cad units/precision/graphicsQuality/colours/defaults/thread', () => {
    const prefs = { ...DEFAULT_CAD_PREFERENCES };
    expect(formatCadLength(prefs, 12.345)).toBe('12.35 mm');
    expect(formatCadLength({ ...prefs, units: 'in', precision: 3 }, 25.4)).toBe('1.000 in');
    expect(cadPixelRatio(prefs, 3)).toBe(2);
    expect(cadPixelRatio({ ...prefs, graphicsQuality: 'low' }, 3)).toBe(1);
    expect(cadViewportBackground(prefs, '#111111')).toBe('#111111');
    expect(cadViewportBackground({ ...prefs, viewportBackground: '#aabbcc' }, '#111111')).toBe(
      '#aabbcc',
    );
    expect(cadViewportEdgeColour(prefs)).toBe('#27272a');
    expect(cadNewDesignDefaults(prefs)).toEqual({ bodyMaterialId: 'aluminium-6061' });
    expect(
      cadNewDesignDefaults({ ...prefs, defaultMaterialId: 'steel-mild', defaultAppearanceId: 'x' }),
    ).toEqual({ bodyMaterialId: 'steel-mild', bodyAppearanceId: 'x' });
    expect(cadThreadStandard(prefs)).toBe('iso-metric');
    expect(cadThreadStandard({ ...prefs, threadStandard: 'ansi-unified' })).toBe('unc');
    expect(cadThreadStandard({ ...prefs, threadStandard: 'bspt' })).toBe('bsp');
  });

  test('pcb gridMm.symbol/footprint positions', () => {
    expect(pcbGridPositions(DEFAULT_PCB_PREFERENCES, 'symbol', 0, 2.54)).toEqual([0, 1.27, 2.54]);
    expect(pcbGridPositions(DEFAULT_PCB_PREFERENCES, 'footprint', 0, 1)).toEqual([0, 0.5, 1]);
    expect(
      pcbGridPositions({ ...DEFAULT_PCB_PREFERENCES, showGrid: false }, 'symbol', 0, 10),
    ).toEqual([]);
  });

  test('vector guides/grid/smart/constrain/brightness', () => {
    const prefs = defaultVectorPreferences();
    expect(vectorGuideColor(prefs, '#docdoc')).toBe('#docdoc');
    prefs.guidesGrid.guideColor = '#ff0000';
    expect(vectorGuideColor(prefs, '#docdoc')).toBe('#ff0000');
    expect(vectorGuideDash(prefs, 'dashed')).toBe('6 4');
    prefs.guidesGrid.guideStyle = 'dots';
    expect(vectorGuideDash(prefs, 'solid')).toBe('0.1 4');
    expect(vectorGridSpacing(prefs, 20)).toBe(20);
    prefs.guidesGrid.gridlineEvery = 72;
    expect(vectorGridSpacing(prefs, 20)).toBe(72);
    expect(vectorGridSubdivisions(prefs, 2)).toBe(2);
    prefs.guidesGrid.subdivisions = 8;
    expect(vectorGridSubdivisions(prefs, 2)).toBe(8);
    expect(vectorGridInFront(prefs, false)).toBe(false);
    prefs.guidesGrid.gridsInBack = false;
    expect(vectorGridInFront(prefs, false)).toBe(true);
    expect(vectorSmartGuidesEnabled(prefs, true)).toBe(true);
    prefs.guidesGrid.smartGuides = false;
    expect(vectorSmartGuidesEnabled(prefs, true)).toBe(false);
    expect(vectorSmartGuideColor(prefs)).toBe('#e64980');
    expect(vectorConstrainAngle(prefs, 15)).toBe(15);
    prefs.general.constrainAngle = 30;
    expect(vectorConstrainAngle(prefs, 15)).toBe(30);
    expect(vectorBrightnessFilter(prefs)).toBeUndefined();
    prefs.userInterface.brightness = 'light';
    expect(vectorBrightnessFilter(prefs)).toBe('brightness(1.6)');
  });

  test('image ui/cursor/zoom/overscroll/checker/tooltips', () => {
    expect(imageUiFontScale(undefined)).toBe(1);
    expect(imageUiFontScale({ interface: { uiScaling: 150, uiFontSize: 'large' } })).toBe(1.875);
    expect(imageShowTooltips(undefined)).toBe(true);
    expect(imageShowTooltips({ interface: { showTooltips: false } })).toBe(false);
    expect(imageCanvasCursor(undefined, 'brush')).toBe('crosshair');
    expect(imageCanvasCursor({ tools: { richCursors: false } }, 'brush')).toBe('default');
    expect(
      imageCanvasCursor({ tools: { richCursors: false, preciseCursors: true } }, 'brush'),
    ).toBe('crosshair');
    expect(imageCanvasCursor(undefined, 'hand')).toBe('grab');
    expect(imageZoomFactor(undefined, -240)).toBeCloseTo(Math.E);
    expect(imageZoomFactor({ tools: { scrubbyZoom: false } }, -100)).toBe(1.1);
    expect(imageZoomFactor({ tools: { animatedZoom: false } }, 100)).toBe(0.9);
    expect(imageClampPan(undefined, { panX: 999, panY: 0 }, 100)).toEqual({ panX: 999, panY: 0 });
    expect(imageClampPan({ tools: { overscroll: false } }, { panX: 999, panY: -999 }, 100)).toEqual(
      { panX: 100, panY: -100 },
    );
    expect(imageChecker(undefined)).toEqual({
      divisions: 32,
      colour1: [0.85, 0.85, 0.85],
      colour2: [0.65, 0.65, 0.65],
    });
    const custom = imageChecker({
      transparencyGamut: { gridSize: 'large', gridColour1: '#ff0000', gridColour2: '#0000ff' },
    });
    expect(custom.divisions).toBe(16);
    expect(custom.colour1).toEqual([1, 0, 0]);
    expect(custom.colour2).toEqual([0, 0, 1]);
  });

  test('blender quality/lineWidth/font/input/navigation/colour/studio', () => {
    const prefs = blenderDefaults();
    expect(blenderPixelRatio(prefs, 3)).toBe(2);
    expect(
      blenderPixelRatio({ ...prefs, viewport: { ...prefs.viewport, quality: 'low' } }, 3),
    ).toBe(1);
    expect(
      blenderPixelRatio({ ...prefs, viewport: { ...prefs.viewport, quality: 'low' } }, 3),
    ).toBe(1);
    expect(blenderLineWidth(prefs)).toBe(1);
    expect(blenderLineWidth({ ...prefs, lineWidth: 99 })).toBe(4);
    expect(blenderFontSize(prefs)).toBe(11);
    expect(blenderDragThresholdScale(prefs)).toBe(1);
    expect(
      blenderDragThresholdScale({ ...prefs, input: { ...prefs.input, dragThreshold: 6 } }),
    ).toBe(2);
    expect(blenderDabPressure(prefs, 0.5)).toBe(0.5);
    expect(
      blenderDabPressure({ ...prefs, input: { ...prefs.input, tabletPressure: false } }, 0.5),
    ).toBe(1);
    expect(blenderZoomToMouse(prefs)).toBe(true);
    expect(blenderOrbitStyle(prefs)).toEqual({ screenSpacePanning: false, rotateSpeed: 1 });
    expect(
      blenderOrbitStyle({ ...prefs, navigation: { ...prefs.navigation, orbitStyle: 'trackball' } }),
    ).toEqual({ screenSpacePanning: true, rotateSpeed: 1.4 });
    expect(blenderToneExposure(prefs)).toBe(1);
    expect(
      blenderToneExposure({
        ...prefs,
        colourManagement: { ...prefs.colourManagement, exposure: 1, gamma: 1 },
      }),
    ).toBe(2);
    expect(blenderStudioLightIntensity(prefs)).toBe(1.2);
    expect(
      blenderStudioLightIntensity({
        ...prefs,
        lights: { ...prefs.lights, studioLight: 'studio-sunset' },
      }),
    ).toBe(1.45);
  });
});
