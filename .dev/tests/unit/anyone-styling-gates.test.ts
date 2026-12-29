import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const vendor = [
  'packages/client/src/components/hairline/',
  'packages/client/src/components/react-bits/',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir), { recursive: true, encoding: 'utf8' })
    .map((entry) => path.join(dir, entry))
    .filter((file) => /\.(ts|tsx)$/.test(file))
    .filter((file) => !file.includes('/node_modules/'))
    .filter((file) => !vendor.some((prefix) => file.startsWith(prefix)));
}

describe('anyone + styling gates (rows 16/21)', () => {
  const files = [...sourceFiles('packages/client/src'), ...sourceFiles('packages/server/src')];
  test('no hardcoded /home/hatch in app source', () => {
    const offenders = files.filter((file) =>
      readFileSync(path.join(root, file), 'utf8').includes('/home/hatch'),
    );
    expect(offenders).toEqual([]);
  });
  test('no native colour inputs in app source (react-colorful everywhere)', () => {
    const offenders = files.filter((file) =>
      readFileSync(path.join(root, file), 'utf8').includes('type="color"'),
    );
    expect(offenders).toEqual([]);
  });
});
