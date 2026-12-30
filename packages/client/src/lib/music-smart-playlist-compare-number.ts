import type { SmartOperator } from './music-smart-playlist';

export function compareNumber(actual: number, operator: SmartOperator, expected: number): boolean {
  switch (operator) {
    case 'greaterThan':
      return actual > expected;
    case 'lessThan':
      return actual < expected;
    case 'atLeast':
      return actual >= expected;
    case 'atMost':
      return actual <= expected;
    case 'is':
      return actual === expected;
    case 'isNot':
      return actual !== expected;
    default:
      return false;
  }
}
