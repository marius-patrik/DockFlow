import { autoMacroForEvent } from './auto-macro-for-event';
import { canRunMacro } from './can-run-macro';
import { findMacro } from './find-macro';
import type {
  DocumentEvent,
  DocumentMacro,
  MacroLibrary,
  MacroRunDecision,
  TrustCenter,
} from './macros';

/**
 * Auto macros resolve by name from the library and obey the same
 * security gate as manual runs — they never bypass Trust Center.
 */
export function resolveAutoMacro(
  library: MacroLibrary,
  trust: TrustCenter,
  event: DocumentEvent,
  context: { documentId?: string; location?: string } = {},
): { macro: DocumentMacro; decision: MacroRunDecision } | null {
  const macro = findMacro(library, autoMacroForEvent(event));
  if (!macro) return null;
  return { macro, decision: canRunMacro(trust, macro, context) };
}
