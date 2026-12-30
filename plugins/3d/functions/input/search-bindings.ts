import type { BlenderInput, BlenderKeyBinding } from '../scene-types';

/** Search bindings by operator, label or chord (case-insensitive). */
export function searchBindings(state: BlenderInput, query: string): BlenderKeyBinding[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return state.bindings;
  return state.bindings.filter(
    (binding) =>
      binding.operator.toLowerCase().includes(needle) ||
      binding.label.toLowerCase().includes(needle) ||
      binding.chord.toLowerCase().includes(needle) ||
      binding.context.toLowerCase().includes(needle),
  );
}
