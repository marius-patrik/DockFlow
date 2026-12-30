import { type DocumentMacro, MACRO_MAX_STEPS, type MacroRunResult, type MacroStep } from './macros';
import { validateMacroStep } from './validate-macro-step';

/**
 * Runs steps through the caller's executor (editor adapter client-side,
 * document-model adapter server-side). Unknown/code steps are rejected
 * before anything executes; the step cap bounds every run.
 */
export function runMacro(
  macro: DocumentMacro,
  execute: (step: MacroStep, index: number) => void,
): MacroRunResult {
  const log: string[] = [];
  if (macro.steps.length > MACRO_MAX_STEPS) {
    return { executed: 0, log, error: `Macro exceeds ${MACRO_MAX_STEPS} step sandbox cap` };
  }
  for (const [index, step] of macro.steps.entries()) {
    if (!validateMacroStep(step)) {
      return { executed: index, log, error: `Step ${index + 1} is not an allowed macro step` };
    }
    try {
      execute(step, index);
      log.push(`${index + 1}. ${step.kind}`);
    } catch (cause) {
      return {
        executed: index,
        log,
        error: cause instanceof Error ? cause.message : `Step ${index + 1} failed`,
      };
    }
  }
  return { executed: macro.steps.length, log, error: null };
}
