import { type CadDiagnosticCode, type CadLocale, DIAGNOSTICS } from './accessibility';

/** Localised diagnostic with parameter values intact. */
export function cadDiagnostic(
  code: CadDiagnosticCode,
  params: Record<string, string | number>,
  locale: CadLocale,
): string {
  return DIAGNOSTICS[code][locale](params).trim();
}
