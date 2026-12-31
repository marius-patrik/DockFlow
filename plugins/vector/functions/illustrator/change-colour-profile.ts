import type { ProfileChangeResult, RenderingIntent } from './lifecycle';
import { normalizeDocument, type VectorDocument } from './model';
import { convertColorMode } from './prepress';

/**
 * Assign = reinterpret numbers under a new profile (colours shift on
 * screen, values unchanged). Convert = rewrite values to preserve
 * appearance (gamut shifts reported). Mode switch converts.
 */
export function changeColourProfile(
  doc: VectorDocument,
  target: { mode: 'rgb' | 'cmyk'; profile: string },
  action: 'assign' | 'convert',
  intent: RenderingIntent = 'relative-colorimetric',
  blackPointCompensation = true,
): ProfileChangeResult {
  if (action === 'assign') {
    return {
      document: { ...normalizeDocument(structuredClone(doc)), colorMode: target.mode },
      shifts: [],
      warning: `Assigned ${target.profile}: colour values are unchanged, so appearance shifts wherever the profiles differ.`,
    };
  }
  const converted =
    target.mode === doc.colorMode
      ? { document: normalizeDocument(structuredClone(doc)), shifts: [] }
      : convertColorMode(doc, target.mode);
  return {
    document: converted.document,
    shifts: converted.shifts,
    warning:
      converted.shifts.length > 0
        ? `Converted to ${target.profile} (${intent}${blackPointCompensation ? ', black point compensation' : ''}): ${converted.shifts.length} colour(s) sit outside the target gamut and shift.`
        : `Converted to ${target.profile} (${intent}${blackPointCompensation ? ', black point compensation' : ''}): no gamut shifts.`,
  };
}
