import type { BlenderWorkspacePreferences } from '../scene-types';
import { BLENDER_DEFAULT_FONT_SIZE_PX } from './builtin-layouts';

export function defaultPreferences(): BlenderWorkspacePreferences {
  return {
    resolutionScale: 1,
    lineWidth: 1,
    showSplash: true,
    tooltips: true,
    pythonTooltips: false,
    developerExtras: false,
    themePreset: 'blenderDark',
    keymapPreset: 'blender',
    fontSize: BLENDER_DEFAULT_FONT_SIZE_PX,
    uiFont: 'Inter',
    monoFont: 'JetBrains Mono',
    hinting: 'slight',
    subpixel: true,
    input: { dragThreshold: 3, tabletPressure: true, emulateThreeButtonMouse: false },
    navigation: { orbitStyle: 'turntable', zoomToMouse: true, autoDepth: false },
    system: { memoryLimitMb: 4096, undoSteps: 32, computeDevice: 'cpu' },
    filePaths: { textures: '', fonts: '', sounds: '', scripts: '' },
    saveLoad: { compressFile: true, loadUi: true, autoSave: true, autoSaveMinutes: 2 },
    animation: { frameRate: 24, syncToAudio: false, defaultInterpolation: 'bezier' },
    editing: { globalUndo: true, greasePencilUndo: true, sculptUndo: true },
    viewport: { quality: 'high', showGizmos: true, textSize: 12 },
    lights: { studioLight: 'studio-city', matcap: 'matcap-clay' },
    colourManagement: { viewTransform: 'agx', look: 'none', exposure: 0, gamma: 1 },
  };
}
