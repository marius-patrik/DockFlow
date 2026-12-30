import type { DocumentMacro, MacroDebugSession, MacroStep } from './macros';
import { validateMacroStep } from './validate-macro-step';

export function stepInto(
  session: MacroDebugSession,
  macro: DocumentMacro,
  execute: (step: MacroStep, index: number) => void,
): MacroDebugSession {
  if (session.done || session.nextIndex >= macro.steps.length) {
    return { ...session, done: true };
  }
  const step = macro.steps[session.nextIndex];
  if (!step || !validateMacroStep(step)) {
    return { ...session, done: true, log: [...session.log, 'Rejected disallowed step'] };
  }
  execute(step, session.nextIndex);
  const nextIndex = session.nextIndex + 1;
  return {
    ...session,
    nextIndex,
    done: nextIndex >= macro.steps.length,
    log: [...session.log, `${nextIndex}. ${step.kind}`],
  };
}
