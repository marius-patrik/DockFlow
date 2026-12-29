import { describe, expect, test } from 'bun:test';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');

describe('teaching empty states (UX §3)', () => {
  test('every PanelEmpty site carries an action, never a bare message', () => {
    const offenders: string[] = [];
    let sites = 0;
    for (const file of globSync('packages/client/src/**/*.tsx', { cwd: root })) {
      if (file === 'packages/client/src/components/PanelStates.tsx') continue;
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const match of text.matchAll(/<PanelEmpty\b[\s\S]*?(\/?)>/g)) {
        sites += 1;
        if (match[1] === '/') {
          const line = text.slice(0, match.index).split('\n').length;
          offenders.push(`${file}:${line}`);
        }
      }
    }
    expect(sites).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  }, 30_000);
});
