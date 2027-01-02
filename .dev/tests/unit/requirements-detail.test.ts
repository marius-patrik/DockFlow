import { describe, expect, test } from 'bun:test';
import {
  detailFindings,
  sharedEvidenceFindings,
  stripChecklistDetail,
  stripProseDetail,
  stripRowDetail,
} from '../../scripts/requirements-detail';

const resolve = (candidate: string) =>
  candidate === 'packages/client/src/lib/sheet-model.ts'
    ? 'plugins/sheet/functions/sheet-model.ts'
    : candidate.startsWith('packages/')
      ? candidate
      : null;

describe('requirements implementation detail', () => {
  test('row strip removes slice, date, branch, path and count detail', () => {
    const row =
      '- [x] Zoom fit — slice 24, unit tests 2026-12-27 (`packages/client/src/lib/cad/zoom.ts`, agent/foo-bar, 535/718 checked)';
    const next = stripRowDetail(row);
    expect(next).toBe('- [x] Zoom fit — unit tests');
  });

  test('measured inventory counts are restated detail, stripped to behaviour', () => {
    const row =
      '- [x] Every FK indexed — gate (48 tables, 0 errors); namespace (2165 keys, parity-gated); all 57 menu items register';
    expect(detailFindings('x.md', row, () => true).map((f) => f.kind)).toEqual([
      'restated-count',
    ]);
    const next = stripRowDetail(row);
    expect(next).not.toMatch(/\d+ (tables|keys|menu items)/);
    expect(next).toContain('all menu items register');
    expect(detailFindings('x.md', next, () => true)).toEqual([]);
  });

  test('behaviour numbers survive', () => {
    const row = '- [ ] KiCad 7/8 files open and upgrade; 16/9 aspect, top 10 items';
    expect(stripRowDetail(row)).toBe(row);
    expect(detailFindings('x.md', row, () => true)).toEqual([]);
  });

  test('dead prose paths rewrite to the unique current location', () => {
    const text = 'Engine in `packages/client/src/lib/sheet-model.ts` today.\n';
    expect(stripChecklistDetail(text, resolve)).toContain(
      '`plugins/sheet/functions/sheet-model.ts`',
    );
  });

  test('preserved contract detail is exempt, rows above it stay gated', () => {
    const text = [
      'Counts: 12 checked / 3 open',
      '',
      '## Preserved contract detail (former plan: x.md; disposition: preserved)',
      '',
      'Counts: 12 checked / 3 open in `packages/client/src/lib/gone.ts`',
      '',
    ].join('\n');
    const findings = detailFindings('x.md', text, () => false);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.line).toBe(1);
    expect(stripChecklistDetail(text, resolve)).toContain(
      'Counts: 12 checked / 3 open in `packages/client/src/lib/gone.ts`',
    );
  });

  test('gate flags slice refs and restated counts', () => {
    const text = '- [x] Thing — slice 3\n\nCounts: 12 checked / 3 open\n';
    const kinds = detailFindings('x.md', text, () => true).map((f) => f.kind);
    expect(kinds).toContain('slice-ref');
    expect(kinds).toContain('restated-count');
  });
  test('prose and headings carry no slice/batch or parity-count history', () => {
    const text = [
      '# KiCad board setup completion (slice 33)',
      '',
      'Status: partial, parity 172/176 in the requirements checklist.',
      '',
      '- [x] Recent projects — verified kicad-smoke slice-41 checks',
      '',
      '§5 9/2 · §6 5/3. The checked core is the foundation.',
    ].join('\n');
    const kinds = detailFindings('x.md', text, () => true).map((f) => f.kind);
    expect(kinds).toEqual(['slice-ref', 'restated-count', 'slice-ref', 'restated-count']);
    const stripped = stripChecklistDetail(text, resolve);
    expect(detailFindings('x.md', stripped, () => true)).toEqual([]);
    expect(stripped).toContain('# KiCad board setup completion');
    expect(stripped).toContain('The checked core is the foundation.');
    expect(stripProseDetail('Contract (parity §13, slice 31)')).toBe('Contract (parity §13)');
    expect(stripProseDetail('Geometry Nodes core (slice 27, parity §9)')).toBe(
      'Geometry Nodes core (parity §9)',
    );
    expect(stripProseDetail('VS Code commands batch 3 (parity §30)')).toBe(
      'VS Code commands (parity §30)',
    );
  });

  test('shared evidence suffix must name its evidence; batch labels stripped', () => {
    const bare = ['- [x] A — next27', '- [x] B — next27', '- [x] C — next27'].join('\n');
    expect(sharedEvidenceFindings('x.md', bare)).toHaveLength(1);
    expect(stripRowDetail('- [x] A — next27')).toBe('- [x] A');
    const named = bare.replaceAll('next27', 'shared evidence: command catalogue gate');
    expect(sharedEvidenceFindings('x.md', named)).toEqual([]);
    // Generic wording without the marker fails; derivation adds it.
    const generic = [
      '- [x] A — unit tests + cad-smoke',
      '- [x] B — unit tests + cad-smoke',
      '- [x] C — unit tests + cad-smoke',
    ].join('\n');
    expect(sharedEvidenceFindings('x.md', generic)).toHaveLength(1);
    const marked = stripChecklistDetail(generic, resolve);
    expect(marked).toContain('— shared evidence: unit tests + cad-smoke');
    expect(sharedEvidenceFindings('x.md', marked)).toEqual([]);
    // Parenthetical evidence groups are seen and marked too.
    const paren = ['- [x] A (slide-smoke)', '- [x] B (slide-smoke)', '- [x] C (slide-smoke)'].join(
      '\n',
    );
    expect(sharedEvidenceFindings('x.md', paren)).toHaveLength(1);
    expect(stripChecklistDetail(paren, resolve)).toContain('— shared evidence: slide-smoke');
  });
});
