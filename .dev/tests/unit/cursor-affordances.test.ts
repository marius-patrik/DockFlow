import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Cursor affordances (UX §14, TODO row 49): the base layer in
 * index.css is the one systemic owner — actionable controls point,
 * text fields take the I-beam, draggables grab, resize handles show
 * their axis, disabled controls say not-allowed. These tests read the
 * shipped rules and assert the cursor each surface class resolves to.
 */
const root = path.join(import.meta.dir, '../../..');
const css = readFileSync(path.join(root, 'packages/client/src/index.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

/** Cursor declared by the rule whose selector list contains `selector`. */
function cursorFor(selector: string): string {
  for (const match of css.matchAll(/([^{}]+)\{\s*cursor:\s*([a-z-]+);/g)) {
    const selectors = (match[1] ?? '').split(',').map((s) => s.trim());
    if (selectors.includes(selector)) return match[2] ?? '';
  }
  throw new Error(`no cursor rule for ${selector}`);
}

describe('cursor affordances', () => {
  test('actionable controls point', () => {
    expect(cursorFor('button:not(:disabled)')).toBe('pointer');
    expect(cursorFor('[role="button"]:not([aria-disabled="true"])')).toBe('pointer');
    expect(cursorFor('summary')).toBe('pointer');
    expect(cursorFor('select:not(:disabled)')).toBe('pointer');
    expect(cursorFor('input[type="checkbox"]:not(:disabled)')).toBe('pointer');
  });

  test('text entry surfaces take the I-beam', () => {
    expect(cursorFor('textarea:not(:disabled)')).toBe('text');
    expect(cursorFor('[contenteditable="true"]')).toBe('text');
  });

  test('draggables grab, then grabbing while held', () => {
    expect(cursorFor('[draggable="true"]:not([aria-disabled="true"])')).toBe('grab');
    expect(cursorFor('[draggable="true"]:active:not([aria-disabled="true"])')).toBe('grabbing');
  });

  test('resize handles show their axis', () => {
    expect(cursorFor('[data-resize-handle="horizontal"]')).toBe('col-resize');
    expect(cursorFor('[role="separator"][aria-orientation="vertical"]')).toBe('col-resize');
    expect(cursorFor('[data-resize-handle="vertical"]')).toBe('row-resize');
    expect(cursorFor('[role="separator"][aria-orientation="horizontal"]')).toBe('row-resize');
  });

  test('disabled controls say not-allowed', () => {
    expect(cursorFor('button:disabled')).toBe('not-allowed');
    expect(cursorFor('input:disabled')).toBe('not-allowed');
    expect(cursorFor('[aria-disabled="true"]')).toBe('not-allowed');
  });

  test('shared Button and Input let the disabled cursor show', () => {
    // pointer-events-none on a natively disabled control hides the
    // not-allowed cursor entirely; the disabled state itself already
    // blocks activation, so the shared primitives must not suppress it.
    for (const file of [
      'packages/client/src/components/ui/button.tsx',
      'packages/client/src/components/ui/input.tsx',
    ]) {
      const primitive = tsStructure(readFileSync(path.join(root, file), 'utf8'));
      const classTokens = primitive.stringLiterals.flatMap((text) => text.split(/\s+/));
      expect(classTokens).toContain('disabled:cursor-not-allowed');
    }
  });
});
