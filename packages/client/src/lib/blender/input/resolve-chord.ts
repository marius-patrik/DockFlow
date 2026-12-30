import type { BlenderInput, BlenderKeyBinding } from '../scene-types';
import { effectiveChord } from './effective-chord';

/** Resolve a chord in a context. Panel-focus scoping: an unfocused
 * scene panel resolves nothing. Context-specific beats global;
 * disabled bindings never win. Spacebar follows the preference. */
export function resolveChord(
  state: BlenderInput,
  chord: string,
  context: string,
  panelFocused: boolean,
): BlenderKeyBinding | null {
  if (!panelFocused) return null;
  const effective = effectiveChord(state, chord);
  if (!effective) return null;
  if (effective === 'Space' && context !== 'animation') {
    const action = state.preferences.spacebarAction;
    return {
      id: 'spacebar-preference',
      operator:
        action === 'play' ? 'anim.play' : action === 'tools' ? 'wm.toolbar' : 'wm.searchMenu',
      label: `Spacebar: ${action}`,
      context,
      chord: 'Space',
      enabled: true,
      builtin: true,
    };
  }
  const candidates = state.bindings.filter(
    (binding) => binding.enabled && binding.chord === effective,
  );
  return (
    candidates.find((binding) => binding.context === context) ??
    candidates.find((binding) => binding.context === 'global') ??
    null
  );
}
