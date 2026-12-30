import type { BlenderInput, BlenderKeymapPreset } from '../scene-types';
import { MODAL_SEED } from './input-catalogue';
import { seedBindings } from './seed-bindings';

export function defaultInput(preset: BlenderKeymapPreset = 'blender'): BlenderInput {
  return {
    preset,
    bindings: seedBindings(preset),
    modalKeymaps: structuredClone(MODAL_SEED),
    preferences: {
      numpadEmulation: false,
      emulateThreeButtonMouse: false,
      selectMouse: 'left',
      dragThresholdPx: 3,
      tweakEvents: true,
      continuousGrab: false,
      tabletPressure: true,
      tabletTilt: true,
      touchOrbit: true,
      touchPan: true,
      touchZoom: true,
      touchRotate: true,
      tapSelect: true,
      spacebarAction: 'play',
      pieOnDrag: true,
      shortcutOs: 'auto',
    },
    palette: ['#e06c75', '#98c379', '#61afef', '#e5c07b', '#c678dd', '#56b6c2'],
    gammaAwareDisplay: true,
    eyedropperSample: '#61afef',
  };
}
