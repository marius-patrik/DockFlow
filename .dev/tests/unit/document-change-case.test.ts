import { describe, expect, test } from 'bun:test';
import { changeCase } from '../../../packages/client/src/lib/document/change-case';

describe('changeCase', () => {
  test('lower and upper', () => {
    expect(changeCase('HeLLo Žluťoučký', 'lower')).toBe('hello žluťoučký');
    expect(changeCase('HeLLo Žluťoučký', 'upper')).toBe('HELLO ŽLUŤOUČKÝ');
  });

  test('toggle', () => {
    expect(changeCase('tOGGLE cASE 123', 'toggle')).toBe('Toggle Case 123');
  });

  test('capitalize each word', () => {
    expect(changeCase('the QUICK brown-fox', 'capitalize')).toBe('The Quick Brown-Fox');
    expect(changeCase("don't stop", 'capitalize')).toBe("Don't Stop");
  });

  test('sentence case', () => {
    expect(changeCase('HELLO WORLD. HOW ARE YOU? FINE! ok', 'sentence')).toBe(
      'Hello world. How are you? Fine! Ok',
    );
    expect(changeCase('  first. second', 'sentence')).toBe('  First. Second');
  });
});
