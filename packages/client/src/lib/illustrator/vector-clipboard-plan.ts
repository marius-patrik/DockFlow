import type { VectorPreferences } from './workspace';

/**
 * File Handling & Clipboard preferences (parity §23) resolved into the
 * copy action the Export panel performs. Stock preferences
 * (clipboardFormat 'svg', copyAsSvg true) reproduce the previous
 * copy-as-SVG behaviour exactly.
 *
 * - 'svg': SVG code as clipboard text.
 * - 'pdf': PDF blob on the clipboard, plus the SVG code as text when
 *   copyAsSvg ("Include SVG Code") is on.
 * - 'aicb': Adobe's proprietary clipboard format cannot be written
 *   from a browser clipboard; the plan names that refusal and falls
 *   back to the SVG code only when copyAsSvg is on.
 */
export interface VectorClipboardPlan {
  format: 'svg' | 'pdf' | 'aicb';
  /** Also place the SVG code as clipboard text. */
  includeSvgCode: boolean;
  /** Named refusal when the preferred format cannot be honoured. */
  refusal?: string;
}

export function vectorClipboardPlan(prefs: VectorPreferences): VectorClipboardPlan {
  const { clipboardFormat, copyAsSvg } = prefs.fileHandling;
  if (clipboardFormat === 'pdf') {
    return { format: 'pdf', includeSvgCode: copyAsSvg };
  }
  if (clipboardFormat === 'aicb') {
    return {
      format: 'aicb',
      includeSvgCode: copyAsSvg,
      refusal: 'AICB clipboard format is not writable from the browser',
    };
  }
  return { format: 'svg', includeSvgCode: true };
}
