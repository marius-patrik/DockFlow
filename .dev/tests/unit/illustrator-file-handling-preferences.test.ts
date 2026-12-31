import { describe, expect, test } from 'bun:test';
import { defaultVectorPreferences } from '@dockflow/plugin-vector/functions/illustrator/default-vector-preferences';
import { vectorClipboardPlan } from '../../../plugins/vector/functions/illustrator/vector-clipboard-plan';
import type { VectorPreferences } from '../../../plugins/vector/functions/illustrator/workspace';

const withFileHandling = (patch: Partial<VectorPreferences['fileHandling']>): VectorPreferences => {
  const prefs = defaultVectorPreferences();
  return { ...prefs, fileHandling: { ...prefs.fileHandling, ...patch } };
};

describe('vector File Handling & Clipboard preferences (§23)', () => {
  test('stock preferences reproduce copy-as-SVG', () => {
    expect(vectorClipboardPlan(defaultVectorPreferences())).toEqual({
      format: 'svg',
      includeSvgCode: true,
    });
    expect(defaultVectorPreferences().fileHandling.pdfCompatibility).toBe(true);
  });

  test('svg format always includes the SVG code', () => {
    expect(
      vectorClipboardPlan(withFileHandling({ clipboardFormat: 'svg', copyAsSvg: false })),
    ).toEqual({ format: 'svg', includeSvgCode: true });
  });

  test('pdf format follows the copy-as-SVG toggle for the text payload', () => {
    expect(
      vectorClipboardPlan(withFileHandling({ clipboardFormat: 'pdf', copyAsSvg: true })),
    ).toEqual({ format: 'pdf', includeSvgCode: true });
    expect(
      vectorClipboardPlan(withFileHandling({ clipboardFormat: 'pdf', copyAsSvg: false })),
    ).toEqual({ format: 'pdf', includeSvgCode: false });
  });

  test('aicb is a named refusal with SVG fallback only when copy-as-SVG is on', () => {
    const withFallback = vectorClipboardPlan(
      withFileHandling({ clipboardFormat: 'aicb', copyAsSvg: true }),
    );
    expect(withFallback.format).toBe('aicb');
    expect(withFallback.includeSvgCode).toBe(true);
    expect(withFallback.refusal).toContain('AICB');
    const withoutFallback = vectorClipboardPlan(
      withFileHandling({ clipboardFormat: 'aicb', copyAsSvg: false }),
    );
    expect(withoutFallback.includeSvgCode).toBe(false);
    expect(withoutFallback.refusal).toContain('AICB');
  });
});
