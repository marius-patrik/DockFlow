import type { DocumentMacro, MacroRunDecision, TrustCenter } from './macros';

export function canRunMacro(
  trust: TrustCenter,
  macro: DocumentMacro,
  context: { documentId?: string; location?: string } = {},
): MacroRunDecision {
  if (context.documentId && trust.trustedDocuments.includes(context.documentId)) {
    return { allowed: true, prompt: false, reason: 'Trusted document' };
  }
  if (
    context.location &&
    trust.trustedLocations.some((prefix) => context.location?.startsWith(prefix))
  ) {
    return { allowed: true, prompt: false, reason: 'Trusted location' };
  }
  switch (trust.level) {
    case 'enable-all':
      return { allowed: true, prompt: false, reason: 'All macros enabled' };
    case 'disable-all':
      return { allowed: false, prompt: false, reason: 'All macros disabled' };
    case 'signed-only':
      if (macro.signedBy && trust.trustedPublishers.includes(macro.signedBy)) {
        return {
          allowed: true,
          prompt: false,
          reason: `Signed by trusted publisher ${macro.signedBy}`,
        };
      }
      return {
        allowed: false,
        prompt: false,
        reason: 'Macro is not signed by a trusted publisher',
      };
    case 'disable-with-notification':
      return { allowed: false, prompt: true, reason: 'Macros disabled; enable content to run' };
  }
}
