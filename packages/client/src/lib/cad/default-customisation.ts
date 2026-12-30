import type { CadCustomisation } from '../cad-types';
import { DEFAULT_CAD_PREFERENCES } from './customisation';

export function defaultCustomisation(): CadCustomisation {
  return {
    toolbarPins: {
      sketch: [
        'cad.sketch.line',
        'cad.sketch.circle',
        'cad.sketch.rectangle',
        'cad.sketch.dimension',
      ],
      solid: ['cad.solid.extrude', 'cad.solid.pressPull', 'cad.solid.fillet', 'cad.solid.hole'],
      design: ['cad.design.new', 'cad.design.save'],
    },
    shortcutBar: [
      'cad.solid.extrude',
      'cad.sketch.circle',
      'cad.solid.fillet',
      'cad.inspect.measure',
    ],
    markingMenus: {
      face: ['cad.solid.extrude', 'cad.solid.pressPull', 'cad.solid.fillet', 'cad.inspect.measure'],
      edge: ['cad.solid.fillet', 'cad.solid.chamfer', 'cad.inspect.measure'],
      body: ['cad.solid.mirror', 'cad.solid.pattern', 'cad.inspect.measure'],
      sketch: ['cad.sketch.line', 'cad.sketch.circle', 'cad.sketch.dimension', 'cad.sketch.close'],
    },
    mousePreset: 'fusion',
    preferences: { ...DEFAULT_CAD_PREFERENCES },
    addIns: [],
    macro: [],
    macroRecording: false,
  };
}
