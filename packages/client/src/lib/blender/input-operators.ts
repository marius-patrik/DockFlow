import {
  defaultInput,
  exportKeymap,
  INPUT_CATALOGUE,
  normalizeChord,
  normalizeHex,
  normalizeInput,
  parseKeymap,
} from './input';
import type { BlenderSceneDocument } from './scene-types';

/** Input operators (slice 38, §20): the only mutation path for
 * document.input, applied server-side. */

export interface InputOperatorInput {
  operator: (typeof INPUT_CATALOGUE.operators)[number];
  bindingId?: string | undefined;
  operatorId?: string | undefined;
  label?: string | undefined;
  context?: string | undefined;
  chord?: string | undefined;
  preset?: string | undefined;
  key?: string | undefined;
  value?: string | number | boolean | undefined;
  source?: string | undefined;
  color?: string | undefined;
}

export interface InputOperatorResult {
  message: string;
  output: string[];
}

export function applyInputOperator(
  document: BlenderSceneDocument,
  input: InputOperatorInput,
): InputOperatorResult {
  const state = normalizeInput(document);
  const done = (message: string, output: string[] = []): InputOperatorResult => ({
    message,
    output,
  });
  const findBinding = () => {
    const binding = state.bindings.find((entry) => entry.id === input.bindingId);
    if (!binding) throw new Error(`Unknown binding: ${input.bindingId ?? ''}`);
    return binding;
  };

  switch (input.operator) {
    case 'setPreset': {
      if (input.preset !== 'blender' && input.preset !== 'industryCompatible') {
        throw new Error(`Unknown keymap preset: ${input.preset ?? ''}`);
      }
      const fresh = defaultInput(input.preset);
      state.preset = input.preset;
      state.bindings = fresh.bindings;
      return done(`Keymap preset: ${input.preset}`);
    }
    case 'rebindBinding': {
      const binding = findBinding();
      const chord = normalizeChord(input.chord);
      if (!chord) throw new Error(`Invalid chord: ${input.chord ?? ''}`);
      binding.chord = chord;
      return done(`${binding.operator} rebound to ${chord}`);
    }
    case 'addBinding': {
      const operatorId = (input.operatorId ?? '').trim().slice(0, 100);
      const chord = normalizeChord(input.chord);
      if (!operatorId) throw new Error('addBinding needs an operator id');
      if (!chord) throw new Error(`Invalid chord: ${input.chord ?? ''}`);
      if (state.bindings.length >= 512) throw new Error('Binding limit reached');
      const context = (INPUT_CATALOGUE.contexts as readonly string[]).includes(input.context ?? '')
        ? (input.context as string)
        : 'global';
      state.bindings.push({
        id: `bind-user-${state.bindings.length + 1}-${operatorId}`,
        operator: operatorId,
        label: (input.label ?? operatorId).slice(0, 120),
        context,
        chord,
        enabled: true,
        builtin: false,
      });
      return done(`Binding added: ${operatorId} → ${chord}`);
    }
    case 'removeBinding': {
      const binding = findBinding();
      state.bindings = state.bindings.filter((entry) => entry.id !== binding.id);
      return done(`Binding removed: ${binding.operator}`);
    }
    case 'toggleBinding': {
      const binding = findBinding();
      binding.enabled = !binding.enabled;
      return done(`${binding.operator} ${binding.enabled ? 'enabled' : 'disabled'}`);
    }
    case 'restoreDefaults': {
      const fresh = defaultInput(state.preset);
      state.bindings = fresh.bindings;
      state.modalKeymaps = fresh.modalKeymaps;
      return done(`Keymap restored to ${state.preset} defaults`);
    }
    case 'exportKeymap':
      return done('Keymap exported', [exportKeymap(state)]);
    case 'importKeymap': {
      const parsed = parseKeymap(input.source ?? '');
      document.input = { ...state, ...parsed } as typeof state;
      const repaired = normalizeInput(document);
      return done(`Keymap imported: ${repaired.bindings.length} bindings`);
    }
    case 'setModalChord': {
      const modal = state.modalKeymaps.find((entry) => entry.operator === input.operatorId);
      if (!modal) throw new Error(`Unknown modal operator: ${input.operatorId ?? ''}`);
      const field = input.key ?? '';
      if (field === 'numericEntry') {
        modal.numericEntry = input.value !== false && input.value !== 'false';
        return done(`${modal.operator} numeric entry ${modal.numericEntry ? 'on' : 'off'}`);
      }
      if (!['confirm', 'cancel', 'axisX', 'axisY', 'axisZ'].includes(field)) {
        throw new Error(`Unknown modal chord field: ${field}`);
      }
      const chord = normalizeChord(input.chord);
      if (!chord) throw new Error(`Invalid chord: ${input.chord ?? ''}`);
      modal[field as 'confirm' | 'cancel' | 'axisX' | 'axisY' | 'axisZ'] = chord;
      return done(`${modal.operator} ${field} → ${chord}`);
    }
    case 'updatePreference': {
      const key = input.key ?? '';
      const prefs = state.preferences as unknown as Record<string, unknown>;
      if (!(key in prefs)) throw new Error(`Unknown input preference: ${key}`);
      prefs[key] = input.value;
      const repaired = normalizeInput(document);
      return done(
        `Preference ${key} = ${String(repaired.preferences[key as keyof typeof repaired.preferences])}`,
      );
    }
    case 'addPaletteColor': {
      const hex = normalizeHex(input.color);
      if (!hex) throw new Error(`Invalid colour: ${input.color ?? ''}`);
      if (!state.palette.includes(hex)) state.palette.push(hex);
      if (state.palette.length > 64) state.palette = state.palette.slice(-64);
      return done(`Palette colour added: ${hex}`);
    }
    case 'removePaletteColor': {
      const hex = normalizeHex(input.color);
      state.palette = state.palette.filter((entry) => entry !== hex);
      return done(`Palette colour removed: ${hex}`);
    }
    case 'eyedropperSample': {
      const hex = normalizeHex(input.color);
      if (!hex) throw new Error(`Invalid colour: ${input.color ?? ''}`);
      state.eyedropperSample = hex;
      return done(`Eyedropper sample: ${hex}`);
    }
    case 'resetInput': {
      document.input = defaultInput(state.preset);
      return done('Input reset to defaults');
    }
    default:
      throw new Error(`Unknown input operator: ${String(input.operator)}`);
  }
}
