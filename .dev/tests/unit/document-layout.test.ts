import { describe, expect, test } from 'bun:test';
import { DEFAULT_DOCUMENT_PAGE_SETUP } from '@dockflow/plugin-document/functions/document';
import { hyphenationCandidates } from '@dockflow/plugin-document/functions/hyphenation-candidates';
import { COLUMN_PRESETS } from '@dockflow/plugin-document/functions/layout';
import { layoutCatalogue } from '@dockflow/plugin-document/functions/layout-catalogue';
import { layoutTypst } from '@dockflow/plugin-document/functions/layout-typst';
import { normalizeColumns } from '@dockflow/plugin-document/functions/normalize-columns';
import {
  applyPageSetupToTypstSource,
  normalizePageSetup,
} from '@dockflow/plugin-document/functions/page-setup';
import { resolveLayout } from '@dockflow/plugin-document/functions/resolve-layout';
import { typstPreamble } from '@dockflow/server/tiptap-typst/typst-preamble';
import { DEFAULT_PAGE_SETUP } from '@/lib/document-types';

describe('document layout engine', () => {
  test('defaults resolve portrait single column', () => {
    const layout = resolveLayout(DEFAULT_PAGE_SETUP);
    expect(layout.orientation).toBe('portrait');
    expect(layout.widthCm).toBe(21);
    expect(layout.columns.count).toBe(1);
    expect(layout.lineNumbers.mode).toBe('none');
  });

  test('landscape swaps dimensions, custom paper overrides', () => {
    const landscape = resolveLayout({ ...DEFAULT_PAGE_SETUP, orientation: 'landscape' });
    expect(landscape.widthCm).toBe(29.7);
    expect(landscape.heightCm).toBe(21);
    const custom = resolveLayout({
      ...DEFAULT_PAGE_SETUP,
      customPaperCm: { widthCm: 20, heightCm: 15 },
    });
    expect(custom.customPaper).toBe(true);
    expect(custom.widthCm).toBe(20);
  });

  test('column presets and unequal widths resolve to text width', () => {
    expect(COLUMN_PRESETS.three.columns.count).toBe(3);
    const layout = resolveLayout({
      ...DEFAULT_PAGE_SETUP,
      columns: COLUMN_PRESETS.left.columns,
    });
    expect(layout.columnWidthsCm).toHaveLength(2);
    expect(layout.columnWidthsCm[0] ?? 0).toBeLessThan(layout.columnWidthsCm[1] ?? 0);
    expect(normalizeColumns({ count: 99 }).count).toBe(12);
    expect(normalizeColumns('junk').count).toBe(1);
  });

  test('typst clauses for landscape, columns, line numbers, hyphenation', () => {
    const { pageClauses, lines } = layoutTypst({
      ...DEFAULT_PAGE_SETUP,
      orientation: 'landscape',
      columns: { count: 2, spacingCm: 0.8, equalWidth: true, widthsCm: [], lineBetween: true },
      lineNumbers: { mode: 'continuous', startAt: 1, countBy: 1, distanceCm: 0.5 },
      hyphenation: { mode: 'automatic', zoneCm: 0.63, limitConsecutive: 0, hyphenateCaps: true },
    });
    expect(pageClauses).toContain('flipped: true');
    expect(pageClauses).toContain('columns: 2');
    expect(lines.join('\n')).toContain('#set columns(gutter: 0.8cm)');
    expect(lines.join('\n')).toContain('par.line(numbering: "1"');
    expect(lines.join('\n')).toContain('hyphenate: true');
  });

  test('preamble and source rewrite carry layout + gutter', () => {
    const setup = {
      ...DEFAULT_PAGE_SETUP,
      orientation: 'landscape' as const,
      gutterCm: 1,
      columns: { count: 2, spacingCm: 1.27, equalWidth: true, widthsCm: [], lineBetween: false },
    };
    const preamble = typstPreamble(setup);
    expect(preamble).toContain('flipped: true');
    expect(preamble).toContain('columns: 2');
    expect(preamble).toContain('left: 3.5cm');
    const rewritten = applyPageSetupToTypstSource(preamble, {
      ...DEFAULT_DOCUMENT_PAGE_SETUP,
      ...setup,
    });
    expect(rewritten).toContain('paper: "a4"');
    expect(rewritten).toContain('left: 3.5cm');
  });

  test('normalizePageSetup keeps layout fields, clamps junk', () => {
    const normalized = normalizePageSetup({
      ...DEFAULT_DOCUMENT_PAGE_SETUP,
      orientation: 'landscape',
      gutterCm: 99,
      columns: { count: 3 },
      lineNumbers: { mode: 'restart-page', startAt: 5 },
      hyphenation: { mode: 'manual' },
    });
    expect(normalized.orientation).toBe('landscape');
    expect(normalized.gutterCm).toBe(5);
    expect(normalized.columns?.count).toBe(3);
    expect(normalized.lineNumbers?.mode).toBe('restart-page');
    expect(normalized.hyphenation?.mode).toBe('manual');
  });

  test('manual hyphenation candidates skip caps when asked', () => {
    const candidates = hyphenationCandidates('Internationalization and CONFIGURATION management', {
      hyphenateCaps: false,
    });
    expect(candidates.map((c) => c.word)).toEqual(['Internationalization', 'management']);
    expect(candidates[0]?.breaks.length).toBeGreaterThan(0);
  });

  test('catalogue lists presets and modes', () => {
    const catalogue = layoutCatalogue();
    expect(catalogue.columnPresets).toHaveLength(5);
    expect(catalogue.lineNumberModes).toContain('restart-section');
  });
});
