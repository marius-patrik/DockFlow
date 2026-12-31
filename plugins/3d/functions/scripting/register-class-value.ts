import type {
  BlenderRegisteredClass,
  BlenderScriptProperty,
  BlenderScriptValue,
} from '../scene-types';
import {
  isScriptClass,
  ScriptError,
  type ScriptRuntimeValue,
  scriptStr,
} from '../scripting-interpreter';
import type { ScriptRuntime } from './script-runtime';
import { scriptingId } from './scripting-id';

export function registerClassValue(runtime: ScriptRuntime, value: ScriptRuntimeValue): string {
  if (!isScriptClass(value)) throw new ScriptError('register_class expects a class', 0);
  const members = value.__class.members;
  const idname = scriptStr(members.bl_idname ?? value.__class.name);
  const kind: BlenderRegisteredClass['kind'] = idname.includes('_PT_')
    ? 'panel'
    : idname.includes('_MT_')
      ? 'menu'
      : idname.includes('_UL_')
        ? 'uiList'
        : idname.includes('_GGT_')
          ? 'gizmoGroup'
          : members.execute
            ? 'operator'
            : 'propertyGroup';
  const properties: BlenderScriptProperty[] = [];
  for (const [name, member] of Object.entries(members)) {
    if (
      typeof member === 'object' &&
      member !== null &&
      !Array.isArray(member) &&
      '__prop' in member
    ) {
      const record = member as Record<string, ScriptRuntimeValue>;
      properties.push({
        name,
        type: scriptStr(record.__prop!) as BlenderScriptProperty['type'],
        defaultValue: (record.default ?? null) as BlenderScriptValue,
        min: typeof record.min === 'number' ? record.min : -1e9,
        max: typeof record.max === 'number' ? record.max : 1e9,
        items: Array.isArray(record.items) ? record.items.map((item) => scriptStr(item)) : [],
      });
    }
  }
  const entry: BlenderRegisteredClass = {
    id: scriptingId('class'),
    kind,
    name: idname,
    label: scriptStr(members.bl_label ?? value.__class.name),
    region: scriptStr(members.bl_region_type ?? 'WINDOW'),
    properties,
    poll: members.poll ? 'defined' : '',
    sourceTextId: runtime.currentTextId,
  };
  runtime.scripting.registered = [
    ...runtime.scripting.registered.filter((existing) => existing.name !== idname),
    entry,
  ];
  runtime.closures.set(idname, value);
  return idname;
}
