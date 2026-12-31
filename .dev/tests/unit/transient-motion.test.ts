import { describe, expect, test } from 'bun:test';
import { resolveDockAttention } from '../../../packages/client/src/lib/resolve-dock-attention';
import { resolveEditorCursorBlinking } from '../../../packages/client/src/lib/resolve-editor-cursor-blinking';
import { resolveEditorCursorStyle } from '../../../packages/client/src/lib/resolve-editor-cursor-style';
import { resolveTransientMotion } from '../../../packages/client/src/lib/resolve-transient-motion';

describe('transient motion tokens', () => {
  test('valid choices pass, junk falls back per layer', () => {
    expect(resolveTransientMotion('fade', 'fade-zoom')).toBe('fade');
    expect(resolveTransientMotion('none', 'slide')).toBe('none');
    expect(resolveTransientMotion('spin', 'fade-zoom')).toBe('fade-zoom');
    expect(resolveTransientMotion(undefined, 'slide')).toBe('slide');
    expect(resolveTransientMotion(42, 'fade')).toBe('fade');
  });

  test('dock attention defaults to still', () => {
    expect(resolveDockAttention('bounce')).toBe('bounce');
    expect(resolveDockAttention('pulse')).toBe('pulse');
    expect(resolveDockAttention('none')).toBe('none');
    expect(resolveDockAttention(undefined)).toBe('none');
  });

  test('editor cursor style and blinking resolve with stock defaults', () => {
    expect(resolveEditorCursorStyle('block')).toBe('block');
    expect(resolveEditorCursorStyle('underline-thin')).toBe('underline-thin');
    expect(resolveEditorCursorStyle('banana')).toBe('line');
    expect(resolveEditorCursorBlinking('phase')).toBe('phase');
    expect(resolveEditorCursorBlinking('solid')).toBe('solid');
    expect(resolveEditorCursorBlinking(null)).toBe('smooth');
  });
});
