import { describe, expect, test } from 'bun:test';
import { changeCase } from '../../../packages/client/src/lib/change-case';
import { characterCss } from '../../../packages/client/src/lib/character-css';
import { clearFormatting } from '../../../packages/client/src/lib/clear-formatting';
import { deckFonts } from '../../../packages/client/src/lib/deck-fonts';
import { missingFonts } from '../../../packages/client/src/lib/missing-fonts';
import { pushRecent } from '../../../packages/client/src/lib/push-recent';
import { blankDeck, makeSlideShape } from '../../../packages/client/src/lib/slide-model';
import { stepFontSize } from '../../../packages/client/src/lib/step-font-size';
import { substituteFont } from '../../../packages/client/src/lib/substitute-font';

describe('slide font', () => {
  test('size ladder steps like PowerPoint', () => {
    expect(stepFontSize(24, 1)).toBe(28);
    expect(stepFontSize(24, -1)).toBe(20);
    expect(stepFontSize(25, 1)).toBe(28);
    expect(stepFontSize(25, -1)).toBe(24);
    expect(stepFontSize(96, 1)).toBe(104);
    expect(stepFontSize(8, -1)).toBe(7);
  });

  test('change case modes', () => {
    expect(changeCase('hello WORLD. bye now', 'sentence')).toBe('Hello world. Bye now');
    expect(changeCase('Hello World', 'lower')).toBe('hello world');
    expect(changeCase('Hello World', 'upper')).toBe('HELLO WORLD');
    expect(changeCase('hello brave world', 'capitalize')).toBe('Hello Brave World');
    expect(changeCase('Hello', 'toggle')).toBe('hELLO');
  });

  test('clear formatting returns to theme defaults', () => {
    const deck = blankDeck();
    const shape = makeSlideShape({
      kind: 'text',
      text: 'Hi',
      bold: true,
      baseline: 'super',
      highlight: '#ffff00',
      charSpacingPt: 3,
      caps: 'all',
      textGlow: true,
      color: '#ff0000',
      fontFamily: 'Georgia',
      fontSize: 40,
    });
    const cleared = clearFormatting(shape, deck.theme);
    expect(cleared.bold).toBe(false);
    expect(cleared.baseline).toBe('none');
    expect(cleared.highlight).toBe('transparent');
    expect(cleared.charSpacingPt).toBe(0);
    expect(cleared.caps).toBe('none');
    expect(cleared.textGlow).toBe(false);
    expect(cleared.color).toBe(deck.theme.text);
    expect(cleared.fontFamily).toBe(deck.theme.bodyFont);
    expect(cleared.text).toBe('Hi');
  });

  test('missing fonts reported with substitutes', () => {
    const deck = blankDeck();
    deck.slides[0]!.shapes.push(
      makeSlideShape({ kind: 'text', text: 'x', fontFamily: 'Papyrus' }),
      makeSlideShape({ kind: 'text', text: 'y', fontFamily: 'Papyrus' }),
      makeSlideShape({ kind: 'text', text: 'z', fontFamily: 'Georgia' }),
    );
    expect(missingFonts(deck)).toEqual([
      { family: 'Papyrus', substitute: 'Calibri', shapeCount: 2 },
    ]);
    expect(deckFonts(deck)).toContain('Georgia');
    expect(substituteFont('Papyrus')).toBe('Calibri');
    expect(substituteFont('Georgia')).toBe('Georgia');
  });

  test('character CSS projects effects and OpenType options', () => {
    const shape = makeSlideShape({
      kind: 'text',
      text: 'Hi',
      highlight: '#ffff00',
      charSpacingPt: 1.5,
      caps: 'small',
      kerning: false,
      ligatures: 'discretionary',
      numberForm: 'oldstyle',
      numberSpacing: 'tabular',
      stylisticSet: 3,
      textShadow: true,
      baseline: 'super',
    });
    const css = characterCss(shape);
    expect(css.backgroundColor).toBe('#ffff00');
    expect(css.letterSpacing).toBe('1.5pt');
    expect(css.fontVariantCaps).toBe('small-caps');
    expect(css.fontKerning).toBe('none');
    expect(css.fontVariantLigatures).toBe('discretionary-ligatures');
    expect(css.fontVariantNumeric).toBe('oldstyle-nums tabular-nums');
    expect(css.fontFeatureSettings).toBe('"ss03"');
    expect(String(css.textShadow)).toContain('rgba(0,0,0,0.45)');
    expect(String(css.transform)).toContain('translateY(-0.35em)');
  });

  test('recent lists dedupe and cap', () => {
    expect(pushRecent(['Arial', 'Georgia'], 'Georgia')).toEqual(['Georgia', 'Arial']);
    expect(pushRecent(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
});
