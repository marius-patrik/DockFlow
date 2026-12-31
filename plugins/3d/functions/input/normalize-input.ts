import type {
  BlenderInput,
  BlenderKeyBinding,
  BlenderKeymapPreset,
  BlenderModalKeymap,
  BlenderSceneDocument,
} from '../scene-types';
import { asBool } from './as-bool';
import { asRecord } from './as-record';
import { clamp } from './clamp';
import { defaultInput } from './default-input';
import { INPUT_CATALOGUE } from './input-catalogue';
import { normalizeChord } from './normalize-chord';
import { normalizeHex } from './normalize-hex';

/** Junk-tolerant, identity-stable repair of document.input. */
export function normalizeInput(document: BlenderSceneDocument): BlenderInput {
  const raw = asRecord(document.input);
  const preset: BlenderKeymapPreset =
    raw.preset === 'industryCompatible' ? 'industryCompatible' : 'blender';
  const fallback = defaultInput(preset);
  const contexts = new Set<string>(INPUT_CATALOGUE.contexts);

  const seenIds = new Set<string>();
  const bindings: BlenderKeyBinding[] = [];
  const rawBindings = Array.isArray(raw.bindings) ? raw.bindings.slice(0, 512) : null;
  for (const entry of rawBindings ?? fallback.bindings) {
    const record = asRecord(entry);
    const operator = typeof record.operator === 'string' ? record.operator.slice(0, 100) : '';
    const chord = normalizeChord(record.chord);
    if (!operator || !chord) continue;
    let id = typeof record.id === 'string' && record.id ? record.id.slice(0, 100) : '';
    if (!id || seenIds.has(id)) id = `bind-${bindings.length + 1}-${operator}`;
    seenIds.add(id);
    bindings.push({
      id,
      operator,
      label:
        typeof record.label === 'string' && record.label ? record.label.slice(0, 120) : operator,
      context:
        typeof record.context === 'string' && contexts.has(record.context)
          ? record.context
          : 'global',
      chord,
      enabled: asBool(record.enabled, true),
      builtin: asBool(record.builtin, false),
    });
  }
  if (bindings.length === 0) bindings.push(...fallback.bindings);

  const modalKeymaps: BlenderModalKeymap[] = [];
  const rawModal = Array.isArray(raw.modalKeymaps) ? raw.modalKeymaps.slice(0, 64) : null;
  for (const entry of rawModal ?? fallback.modalKeymaps) {
    const record = asRecord(entry);
    const operator = typeof record.operator === 'string' ? record.operator.slice(0, 100) : '';
    if (!operator) continue;
    modalKeymaps.push({
      operator,
      confirm: normalizeChord(record.confirm) || 'LMB',
      cancel: normalizeChord(record.cancel) || 'Esc',
      axisX: normalizeChord(record.axisX) || 'X',
      axisY: normalizeChord(record.axisY) || 'Y',
      axisZ: normalizeChord(record.axisZ) || 'Z',
      numericEntry: asBool(record.numericEntry, true),
    });
  }
  if (modalKeymaps.length === 0) modalKeymaps.push(...fallback.modalKeymaps);

  const prefs = asRecord(raw.preferences);
  const base = fallback.preferences;
  const preferences: BlenderInput['preferences'] = {
    numpadEmulation: asBool(prefs.numpadEmulation, base.numpadEmulation),
    emulateThreeButtonMouse: asBool(prefs.emulateThreeButtonMouse, base.emulateThreeButtonMouse),
    selectMouse: prefs.selectMouse === 'right' ? 'right' : 'left',
    dragThresholdPx: clamp(prefs.dragThresholdPx, 0, 50, base.dragThresholdPx),
    tweakEvents: asBool(prefs.tweakEvents, base.tweakEvents),
    continuousGrab: asBool(prefs.continuousGrab, base.continuousGrab),
    tabletPressure: asBool(prefs.tabletPressure, base.tabletPressure),
    tabletTilt: asBool(prefs.tabletTilt, base.tabletTilt),
    touchOrbit: asBool(prefs.touchOrbit, base.touchOrbit),
    touchPan: asBool(prefs.touchPan, base.touchPan),
    touchZoom: asBool(prefs.touchZoom, base.touchZoom),
    touchRotate: asBool(prefs.touchRotate, base.touchRotate),
    tapSelect: asBool(prefs.tapSelect, base.tapSelect),
    spacebarAction:
      prefs.spacebarAction === 'tools' || prefs.spacebarAction === 'search'
        ? prefs.spacebarAction
        : 'play',
    pieOnDrag: asBool(prefs.pieOnDrag, base.pieOnDrag),
    shortcutOs:
      prefs.shortcutOs === 'mac' || prefs.shortcutOs === 'windows' ? prefs.shortcutOs : 'auto',
  };

  const palette: string[] = [];
  for (const entry of Array.isArray(raw.palette) ? raw.palette.slice(0, 64) : fallback.palette) {
    const hex = normalizeHex(entry);
    if (hex && !palette.includes(hex)) palette.push(hex);
  }

  const state: BlenderInput = {
    preset,
    bindings,
    modalKeymaps,
    preferences,
    palette: palette.length > 0 ? palette : fallback.palette,
    gammaAwareDisplay: asBool(raw.gammaAwareDisplay, true),
    eyedropperSample: normalizeHex(raw.eyedropperSample) || fallback.eyedropperSample,
  };
  document.input = state;
  return state;
}
