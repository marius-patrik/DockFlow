import { describe, expect, test } from 'bun:test';
import { compareOneFunctionBaseline } from '../../scripts/one-function/compare-one-function-baseline';
import { countExportedFunctions } from '../../scripts/one-function/count-exported-functions';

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

describe('compareOneFunctionBaseline', () => {
  const baseline = { multiFunctionFiles: 979, partFiles: 384 };

  test('at or below baseline passes', () => {
    expect(compareOneFunctionBaseline(baseline, baseline)).toEqual([]);
    expect(
      compareOneFunctionBaseline({ multiFunctionFiles: 900, partFiles: 300 }, baseline),
    ).toEqual([]);
  });

  test('growth in either count fails by name', () => {
    expect(
      compareOneFunctionBaseline({ multiFunctionFiles: 980, partFiles: 384 }, baseline),
    ).toEqual(['multi-function files grew: 980 > baseline 979']);
    expect(
      compareOneFunctionBaseline({ multiFunctionFiles: 979, partFiles: 385 }, baseline),
    ).toEqual(['part-NN files grew: 385 > baseline 384']);
  });
});
