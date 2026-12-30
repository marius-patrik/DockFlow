import { ScriptFacade, scriptStr } from '../scripting-interpreter';
import { builtinValue } from './builtin-value';
import { objectFacade } from './object-facade';
import type { ScriptRuntime } from './script-runtime';
import { scriptingId } from './scripting-id';

export function contextFacade(runtime: ScriptRuntime): ScriptFacade {
  const scene = new ScriptFacade(
    'Scene',
    (name) => {
      const animation = runtime.document.animation;
      switch (name) {
        case 'frame_current':
          return runtime.document.sequencer?.currentFrame ?? runtime.scripting.frameCurrent;
        case 'frame_start':
          return animation?.frameStart ?? 1;
        case 'frame_end':
          return animation?.frameEnd ?? 250;
        case 'name':
          return 'Scene';
        default:
          return undefined;
      }
    },
    (name, value) => {
      if (typeof value !== 'number') return false;
      if (name === 'frame_current') {
        runtime.scripting.frameCurrent = Math.round(value);
        if (runtime.document.sequencer) runtime.document.sequencer.currentFrame = Math.round(value);
        return true;
      }
      if (name === 'frame_start' && runtime.document.animation) {
        runtime.document.animation.frameStart = Math.round(value);
        return true;
      }
      if (name === 'frame_end' && runtime.document.animation) {
        runtime.document.animation.frameEnd = Math.round(value);
        return true;
      }
      return false;
    },
  );
  const keymaps = new ScriptFacade('KeyMaps', (name) => {
    if (name !== 'new') return undefined;
    return builtinValue((_args, kwargs) => {
      const keymap = {
        id: scriptingId('keymap'),
        name: scriptStr(kwargs.name ?? '3D View'),
        spaceType: scriptStr(kwargs.space_type ?? 'VIEW_3D'),
        bindings: [] as { type: string; value: string; operator: string }[],
      };
      runtime.scripting.keymaps.push(keymap);
      return new ScriptFacade('KeyMap', (inner) => {
        if (inner === 'name') return keymap.name;
        if (inner !== 'keymap_items') return undefined;
        return new ScriptFacade('KeyMapItems', (method) => {
          if (method !== 'new') return undefined;
          return builtinValue((args, itemKwargs) => {
            const binding = {
              type: scriptStr(itemKwargs.type ?? 'A'),
              value: scriptStr(itemKwargs.value ?? 'PRESS'),
              operator: scriptStr(args[0] ?? ''),
            };
            keymap.bindings.push(binding);
            return { type: binding.type, value: binding.value, idname: binding.operator };
          });
        });
      });
    });
  });
  const windowManager = new ScriptFacade('WindowManager', (name) =>
    name === 'keyconfigs'
      ? new ScriptFacade('KeyConfigs', (inner) =>
          inner === 'addon'
            ? new ScriptFacade('KeyConfig', (deep) => (deep === 'keymaps' ? keymaps : undefined))
            : undefined,
        )
      : undefined,
  );
  return new ScriptFacade('Context', (name) => {
    switch (name) {
      case 'scene':
        return scene;
      case 'mode':
        return runtime.mode;
      case 'active_object': {
        const object = runtime.document.objects.find((entry) => entry.id === runtime.activeId);
        return object ? objectFacade(runtime, object) : null;
      }
      case 'selected_objects':
        return runtime.document.objects
          .filter((object) => runtime.selected.has(object.id))
          .map((object) => objectFacade(runtime, object));
      case 'window_manager':
        return windowManager;
      default:
        return undefined;
    }
  });
}
