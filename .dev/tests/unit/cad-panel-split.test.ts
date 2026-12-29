import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const lines = (path: string) => readFileSync(path, 'utf8').split('\n').length;

describe('CadPanel god-file split (row 28)', () => {
  test('panel under 800 lines, extracted components own their JSX', () => {
    expect(lines('packages/client/src/panels/CadPanel.tsx')).toBeLessThan(800);
    const panel = readFileSync('packages/client/src/panels/CadPanel.tsx', 'utf8');
    for (const name of ['CadSections', 'CadSketchCanvas', 'CadConstraintList']) {
      expect(panel).toContain(`<${name}`);
      expect(lines(`packages/client/src/components/cad/${name}.tsx`)).toBeLessThan(400);
    }
  });
});
