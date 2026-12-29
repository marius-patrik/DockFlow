import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Base UI Menu.GroupLabel throws "MenuGroupContext is missing" unless it
// renders inside Menu.Group / Menu.RadioGroup. DropdownMenuLabel is that
// primitive, so every use outside the ui/ wrappers must sit inside a
// DropdownMenuGroup (or RadioGroup). Regression: GitStatusElement crashed
// the shell with a bare <DropdownMenuLabel>Checkout branch</...>.

const SRC = join(import.meta.dir, '../../../packages/client/src');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === 'ui' && dir.endsWith('components') ? [] : tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

const TAG = /<(\/?)(DropdownMenuGroup|DropdownMenuRadioGroup|DropdownMenuLabel)\b/g;

describe('DropdownMenuLabel group context', () => {
  test('every DropdownMenuLabel is inside a DropdownMenuGroup/RadioGroup', () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const source = readFileSync(file, 'utf8');
      let depth = 0;
      for (const match of source.matchAll(TAG)) {
        const [, closing, tag] = match;
        if (tag === 'DropdownMenuLabel') {
          if (!closing && depth === 0) {
            const line = source.slice(0, match.index).split('\n').length;
            offenders.push(`${file.slice(SRC.length + 1)}:${line}`);
          }
        } else {
          depth += closing ? -1 : 1;
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
