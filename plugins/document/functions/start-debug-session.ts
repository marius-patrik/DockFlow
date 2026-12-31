import type { DocumentMacro, MacroDebugSession } from './macros';

export function startDebugSession(macro: DocumentMacro): MacroDebugSession {
  return { macroName: macro.name, nextIndex: 0, done: macro.steps.length === 0, log: [] };
}
