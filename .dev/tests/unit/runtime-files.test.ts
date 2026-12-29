import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { mockAgentCandidates, mockAgentPath } from '../../../src/server/acp/mock-agent-path';
import { kernelScriptCandidates } from '../../../src/server/cad-kernel';
import { RUNTIME_FILES } from '../../scripts/package-server';

const root = path.resolve(import.meta.dir, '../../..');

describe('runtime files ship with the server, dev tooling stays in .dev/', () => {
  test('every packaged runtime file exists under src/server/', () => {
    for (const [from, to] of RUNTIME_FILES) {
      expect(from.startsWith('src/server/')).toBe(true);
      expect(existsSync(path.join(root, from))).toBe(true);
      expect(to.startsWith('.dev/')).toBe(false);
      expect(to.startsWith('scripts/')).toBe(false);
      expect(to.startsWith('ops/')).toBe(false);
    }
  });

  test('spawned-file resolvers find the checkout layout and probe the archive layout', () => {
    expect(existsSync(mockAgentPath())).toBe(true);
    expect(mockAgentCandidates('/archive')).toContain(
      path.join('/archive', 'acp', 'mock-agent.ts'),
    );
    const kernel = kernelScriptCandidates();
    expect(kernel.some((candidate) => existsSync(candidate))).toBe(true);
    expect(kernelScriptCandidates('/archive')).toContain(path.join('/archive', 'cad', 'kernel.py'));
  });

  test('src/ runtime code references no .dev/ path', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== 'hairline' && entry.name !== 'react-bits') walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const text = readFileSync(full, 'utf8');
          // Quoted path literals only: comments naming a dev script are fine,
          // a runtime spawn/import path into dev tooling is the leak.
          if (/['"](?:\.\.\/)*\.dev\/scripts\/|['"](?:\.\.\/)*\.dev\/ops\//.test(text)) {
            offenders.push(path.relative(root, full));
          }
        }
      }
    };
    walk(path.join(root, 'src'));
    expect(offenders).toEqual([]);
  });
});
