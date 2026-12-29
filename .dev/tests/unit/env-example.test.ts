import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const vendor = [
  'packages/client/src/components/hairline/',
  'packages/client/src/components/react-bits/',
];

// Operating-system / runtime variables the app reads but does not own:
// operators never set these in .env, so they stay out of .env.example.
const systemVars = new Set([
  'DISPLAY',
  'HOME',
  'HTTPS_PROXY',
  'HTTP_PROXY',
  'NODE_ENV',
  'PATH',
  'SHELL',
]);

function sourceFiles(): string[] {
  // Env vars are read server-side; scanning all of src (vendor trees
  // included) is slow enough to time out under load.
  return ['packages/server/src', 'packages/client/src/db']
    .flatMap((dir) =>
      readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' }).map((entry) =>
        path.join(dir, entry),
      ),
    )
    .filter((file) => /\.(ts|tsx)$/.test(file))
    .filter((file) => !vendor.some((prefix) => file.startsWith(prefix)));
}

describe('.env.example completeness (anyone programme, row 102)', () => {
  test('every process.env var read server-side is documented or a system var', () => {
    const documented = new Set(
      [
        ...readFileSync(path.join(root, '.env.example'), 'utf8').matchAll(
          /^#?\s*([A-Z_][A-Z0-9_]*)=/gm,
        ),
      ].map((match) => match[1]),
    );
    const undocumented = new Map<string, string>();
    for (const file of sourceFiles()) {
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const match of text.matchAll(/process\.env\.([A-Z_][A-Z0-9_]*)/g)) {
        const name = match[1] as string;
        if (!documented.has(name) && !systemVars.has(name) && !undocumented.has(name)) {
          undocumented.set(name, file);
        }
      }
      for (const match of text.matchAll(/process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g)) {
        const name = match[1] as string;
        if (!documented.has(name) && !systemVars.has(name) && !undocumented.has(name)) {
          undocumented.set(name, file);
        }
      }
    }
    expect([...undocumented.entries()].map(([name, file]) => `${name} (${file})`)).toEqual([]);
  });
});
