import { describe, expect, test } from 'bun:test';
import { countExportedFunctions } from '../../scripts/one-function/count-exported-functions';
import { isScannedSourceFile } from '../../scripts/one-function/is-scanned-source-file';

describe('countExportedFunctions', () => {
  test('counts declarations, async, default and arrow bindings', () => {
    const source = [
      'export function alpha() {}',
      'export async function beta() {}',
      'export const gamma = (x: number) => x + 1;',
      'export const delta = async () => 1;',
      'export default function epsilon() {}',
    ].join('\n');
    expect(countExportedFunctions(source)).toBe(5);
  });

  test('ignores types, plain consts, classes and re-exports', () => {
    const source = [
      'export interface Shape { x: number }',
      'export type Id = string;',
      'export const LIMIT = 3;',
      'export class Widget {}',
      "export { alpha } from './alpha';",
      'function helper() {}',
      'const local = () => 1;',
    ].join('\n');
    expect(countExportedFunctions(source)).toBe(0);
  });

  test('one exported function is the convention', () => {
    expect(countExportedFunctions('export function only() {}\n')).toBe(1);
  });
});

describe('isScannedSourceFile', () => {
  test('packages and apps sources are in scope', () => {
    expect(isScannedSourceFile('packages/client/src/lib/foo.ts')).toBe(true);
    expect(isScannedSourceFile('apps/cli/src/main.tsx')).toBe(true);
  });

  test('dependency, vendor and declaration files are out of scope', () => {
    expect(isScannedSourceFile('packages/client/node_modules/@myriaddreamin/typst.ts')).toBe(false);
    expect(isScannedSourceFile('packages/client/src/lib/hairline/button.tsx')).toBe(false);
    expect(isScannedSourceFile('packages/client/src/lib/react-bits/card.tsx')).toBe(false);
    expect(isScannedSourceFile('packages/client/src/types.d.ts')).toBe(false);
  });
});
