import type { BlenderSceneDocument } from '../scene-types';
import { colorReadout } from './color-readout';
import { displayChord } from './display-chord';
import { evaluateNumericExpression } from './evaluate-numeric-expression';
import { INPUT_CATALOGUE, type NumericExpressionResult } from './input-catalogue';
import { inputConflicts } from './input-conflicts';
import { normalizeInput } from './normalize-input';
import { resolveChord } from './resolve-chord';
import { searchBindings } from './search-bindings';

/** Readout for panel + inputEvaluate. */
export function inputReadout(
  document: BlenderSceneDocument,
  options: {
    query?: string | undefined;
    chord?: string | undefined;
    context?: string | undefined;
    expression?: string | undefined;
  } = {},
) {
  const state = normalizeInput(document);
  const context = options.context ?? 'global';
  let numeric: NumericExpressionResult | { error: string } | null = null;
  if (options.expression) {
    try {
      numeric = evaluateNumericExpression(options.expression);
    } catch (error) {
      numeric = { error: error instanceof Error ? error.message : 'Expression failed' };
    }
  }
  return {
    preset: state.preset,
    bindingCount: state.bindings.length,
    enabledCount: state.bindings.filter((binding) => binding.enabled).length,
    contexts: INPUT_CATALOGUE.contexts,
    search: searchBindings(state, options.query ?? '')
      .slice(0, 64)
      .map((binding) => ({
        ...binding,
        display: displayChord(binding.chord, state.preferences.shortcutOs),
      })),
    resolved: options.chord ? resolveChord(state, options.chord, context, true) : null,
    resolvedUnfocused: options.chord ? resolveChord(state, options.chord, context, false) : null,
    conflicts: inputConflicts(state),
    modalKeymaps: state.modalKeymaps,
    preferences: state.preferences,
    numeric,
    color: colorReadout(state.eyedropperSample, state.gammaAwareDisplay),
    palette: state.palette,
  };
}
