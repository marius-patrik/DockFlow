import type { BlenderWorkspacePreferences } from '../scene-types';
import { bool } from './bool';
import { clamp } from './clamp';
import { defaultPreferences } from './default-preferences';
import { num } from './num';
import { str } from './str';

export function normalizePreferences(
  raw: Partial<BlenderWorkspacePreferences> | undefined,
): BlenderWorkspacePreferences {
  const base = defaultPreferences();
  const prefs: BlenderWorkspacePreferences = {
    resolutionScale: clamp(num(raw?.resolutionScale, base.resolutionScale), 0.5, 4),
    lineWidth: clamp(num(raw?.lineWidth, base.lineWidth), 0.5, 4),
    showSplash: bool(raw?.showSplash, base.showSplash),
    tooltips: bool(raw?.tooltips, base.tooltips),
    pythonTooltips: bool(raw?.pythonTooltips, base.pythonTooltips),
    developerExtras: bool(raw?.developerExtras, base.developerExtras),
    themePreset: str(raw?.themePreset) || base.themePreset,
    keymapPreset: str(raw?.keymapPreset) || base.keymapPreset,
    fontSize: clamp(num(raw?.fontSize, base.fontSize), 8, 32),
    uiFont: str(raw?.uiFont).slice(0, 80) || base.uiFont,
    monoFont: str(raw?.monoFont).slice(0, 80) || base.monoFont,
    hinting: (['none', 'slight', 'full'].includes(raw?.hinting ?? '')
      ? raw?.hinting
      : base.hinting) as BlenderWorkspacePreferences['hinting'],
    subpixel: bool(raw?.subpixel, base.subpixel),
    input: {
      dragThreshold: clamp(num(raw?.input?.dragThreshold, base.input.dragThreshold), 0, 64),
      tabletPressure: bool(raw?.input?.tabletPressure, base.input.tabletPressure),
      emulateThreeButtonMouse: bool(
        raw?.input?.emulateThreeButtonMouse,
        base.input.emulateThreeButtonMouse,
      ),
    },
    navigation: {
      orbitStyle: raw?.navigation?.orbitStyle === 'trackball' ? 'trackball' : 'turntable',
      zoomToMouse: bool(raw?.navigation?.zoomToMouse, base.navigation.zoomToMouse),
      autoDepth: bool(raw?.navigation?.autoDepth, base.navigation.autoDepth),
    },
    system: {
      memoryLimitMb: clamp(num(raw?.system?.memoryLimitMb, base.system.memoryLimitMb), 256, 262144),
      undoSteps: Math.round(clamp(num(raw?.system?.undoSteps, base.system.undoSteps), 1, 256)),
      computeDevice: str(raw?.system?.computeDevice).slice(0, 40) || base.system.computeDevice,
    },
    filePaths: {
      textures: str(raw?.filePaths?.textures).slice(0, 500),
      fonts: str(raw?.filePaths?.fonts).slice(0, 500),
      sounds: str(raw?.filePaths?.sounds).slice(0, 500),
      scripts: str(raw?.filePaths?.scripts).slice(0, 500),
    },
    saveLoad: {
      compressFile: bool(raw?.saveLoad?.compressFile, base.saveLoad.compressFile),
      loadUi: bool(raw?.saveLoad?.loadUi, base.saveLoad.loadUi),
      autoSave: bool(raw?.saveLoad?.autoSave, base.saveLoad.autoSave),
      autoSaveMinutes: clamp(
        num(raw?.saveLoad?.autoSaveMinutes, base.saveLoad.autoSaveMinutes),
        0.5,
        120,
      ),
    },
    animation: {
      frameRate: clamp(num(raw?.animation?.frameRate, base.animation.frameRate), 1, 240),
      syncToAudio: bool(raw?.animation?.syncToAudio, base.animation.syncToAudio),
      defaultInterpolation:
        str(raw?.animation?.defaultInterpolation).slice(0, 40) ||
        base.animation.defaultInterpolation,
    },
    editing: {
      globalUndo: bool(raw?.editing?.globalUndo, base.editing.globalUndo),
      greasePencilUndo: bool(raw?.editing?.greasePencilUndo, base.editing.greasePencilUndo),
      sculptUndo: bool(raw?.editing?.sculptUndo, base.editing.sculptUndo),
    },
    viewport: {
      quality: str(raw?.viewport?.quality).slice(0, 40) || base.viewport.quality,
      showGizmos: bool(raw?.viewport?.showGizmos, base.viewport.showGizmos),
      textSize: clamp(num(raw?.viewport?.textSize, base.viewport.textSize), 8, 48),
    },
    lights: {
      studioLight: str(raw?.lights?.studioLight).slice(0, 100) || base.lights.studioLight,
      matcap: str(raw?.lights?.matcap).slice(0, 100) || base.lights.matcap,
    },
    colourManagement: {
      viewTransform:
        str(raw?.colourManagement?.viewTransform).slice(0, 40) ||
        base.colourManagement.viewTransform,
      look: str(raw?.colourManagement?.look).slice(0, 40) || base.colourManagement.look,
      exposure: clamp(num(raw?.colourManagement?.exposure, 0), -10, 10),
      gamma: clamp(num(raw?.colourManagement?.gamma, 1), 0.1, 4),
    },
  };
  return prefs;
}
