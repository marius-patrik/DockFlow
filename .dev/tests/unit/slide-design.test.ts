import { describe, expect, test } from 'bun:test';
import { applyBackgroundFill } from '../../../packages/client/src/lib/apply-background-fill';
import { applyColorVariant } from '../../../packages/client/src/lib/apply-color-variant';
import { applyDesignIdea } from '../../../packages/client/src/lib/apply-design-idea';
import { applyThemeScope } from '../../../packages/client/src/lib/apply-theme-scope';
import { backgroundCss } from '../../../packages/client/src/lib/background-css';
import { backgroundStyleFill } from '../../../packages/client/src/lib/background-style-fill';
import { designIdeas } from '../../../packages/client/src/lib/design-ideas';
import { parseThemeXml } from '../../../packages/client/src/lib/parse-theme-xml';
import { resetSlideBackground } from '../../../packages/client/src/lib/reset-slide-background';
import { resizeDeck } from '../../../packages/client/src/lib/resize-deck';
import { rotateHue } from '../../../packages/client/src/lib/rotate-hue';
import { saveCustomTheme } from '../../../packages/client/src/lib/slide-design-save-custom-theme';
import { themeToXml } from '../../../packages/client/src/lib/slide-design-theme-to-xml';
import { themeColors } from '../../../packages/client/src/lib/theme-colors';
import { visibleSlideShapes } from '../../../packages/client/src/lib/visible-slide-shapes';
import { withThemeColors } from '../../../packages/client/src/lib/with-theme-colors';
import { DESIGN_THEMES } from '../../../plugins/slide/functions/slide-design';
import {
  blankDeck,
  slideBackgroundFillSchema,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

describe('slide design (slice 15)', () => {
  test('catalogue themes carry 12 colours; slots sync text/background/accent', () => {
    expect(DESIGN_THEMES.length).toBe(12);
    for (const theme of DESIGN_THEMES) expect(themeColors(theme)).toHaveLength(12);
    const colors = themeColors(DESIGN_THEMES[0]!);
    colors[0] = '#101010';
    colors[1] = '#fafafa';
    colors[4] = '#ff0000';
    const themed = withThemeColors(DESIGN_THEMES[0]!, colors);
    expect(themed.text).toBe('#101010');
    expect(themed.background).toBe('#fafafa');
    expect(themed.accent).toBe('#ff0000');
    expect(rotateHue('#ff0000', 120)).toBe('#00ff00');
  });

  test('colour variant replaces accents; theme scope selected vs all', () => {
    const deck = blankDeck();
    deck.slides.push({ ...deck.slides[0]!, id: 'second' });
    const vivid = applyColorVariant(deck.theme, 'vivid');
    expect(themeColors(vivid)[4]).toBe('#ff0000');
    const selected = applyThemeScope(deck, DESIGN_THEMES[1]!, [deck.slides[0]!.id]);
    expect(selected.slides[0]!.themeOverride?.name).toBe('Midnight');
    expect(selected.slides[1]!.themeOverride).toBeNull();
    expect(selected.theme.name).toBe(deck.theme.name);
    const all = applyThemeScope(selected, DESIGN_THEMES[2]!, null);
    expect(all.theme.name).toBe('Warm Paper');
    expect(all.slides.every((s) => s.themeOverride === null)).toBe(true);
  });

  test('resize maximize fills, fit centres, none keeps geometry', () => {
    const deck = blankDeck();
    const title = deck.slides[0]!.shapes[0]!;
    const fit = resizeDeck(deck, 10, 7.5, 'fit');
    expect(fit.widthIn).toBe(10);
    expect(fit.slides[0]!.shapes[0]!.w).toBeLessThan(title.w);
    expect(fit.slides[0]!.shapes[0]!.x).toBeGreaterThan(0);
    const max = resizeDeck(deck, 10, 7.5, 'maximize');
    expect(max.slides[0]!.shapes[0]!.w).toBeCloseTo(title.w, 5);
    const none = resizeDeck(deck, 8.27, 11.69, 'none');
    expect(none.slides[0]!.shapes[0]!.x).toBe(title.x);
    expect(none.heightIn).toBe(11.69);
  });

  test('background fills render CSS and mirror colour; reset to theme', () => {
    const deck = blankDeck();
    const gradient = backgroundStyleFill(deck.theme, 'accent-gradient');
    expect(backgroundCss(gradient).backgroundImage).toContain('linear-gradient(135deg');
    const applied = applyBackgroundFill(deck, gradient, null);
    expect(applied.slides[0]!.background).toBe(deck.theme.accent);
    const pattern = slideBackgroundFillSchema.parse({
      kind: 'pattern',
      pattern: 'dots',
      patternForeground: '#111111',
      patternBackground: '#eeeeee',
    });
    expect(backgroundCss(pattern).backgroundImage).toContain('radial-gradient');
    const picture = slideBackgroundFillSchema.parse({
      kind: 'picture',
      pictureDataUrl: 'data:image/png;base64,AAAA',
      tile: false,
      alignment: 'top-right',
    });
    expect(backgroundCss(picture).backgroundPosition).toBe('100% 0%');
    const reset = resetSlideBackground(applied, applied.slides[0]!.id);
    expect(reset.slides[0]!.backgroundFill.kind).toBe('solid');
    expect(reset.slides[0]!.background).toBe(deck.theme.background);
  });

  test('theme XML round-trips colours and fonts; junk falls back', () => {
    const theme = DESIGN_THEMES[3]!;
    const parsed = parseThemeXml(themeToXml(theme));
    expect(parsed.name).toBe(theme.name);
    expect(themeColors(parsed)).toEqual(themeColors(theme));
    expect(parsed.headingFont).toBe(theme.headingFont);
    const junk = parseThemeXml('<a:theme name="Junk"></a:theme>');
    expect(junk.name).toBe('Junk');
    expect(themeColors(junk)).toHaveLength(12);
  });

  test('design ideas are content-aware, dismissible, applicable', () => {
    const deck = blankDeck();
    const ideas = designIdeas(deck, 0);
    expect(ideas.some((i) => i.id === 'title-layout')).toBe(true);
    const themeIdea = ideas.find((i) => i.kind === 'theme');
    expect(themeIdea).toBeDefined();
    if (!themeIdea) throw new Error('theme idea missing');
    const applied = applyDesignIdea(deck, 0, themeIdea);
    expect(applied.theme.name).toBe(themeIdea.themeName ?? '');
    const dismissed = { ...deck, designIdeasDismissed: ['title-layout'] };
    expect(designIdeas(dismissed, 0).some((i) => i.id === 'title-layout')).toBe(false);
    expect(designIdeas(deck, 0, 1)[0]!.id).not.toBe(ideas[0]!.id);
  });

  test('custom themes save; background graphics hide; old decks parse', () => {
    const deck = saveCustomTheme(blankDeck(), 'Mine');
    expect(deck.customThemes[0]!.name).toBe('Mine');
    const slide = {
      ...deck.slides[0]!,
      hideBackgroundGraphics: true,
      shapes: deck.slides[0]!.shapes.map((s, i) => ({ ...s, backgroundGraphic: i === 0 })),
    };
    expect(visibleSlideShapes(slide)).toHaveLength(slide.shapes.length - 1);
    const old = slideDeckSchema.parse({
      title: 'Old',
      slides: [{ id: 'a', shapes: [] }],
    });
    expect(old.slides[0]!.backgroundFill.kind).toBe('solid');
    expect(old.customThemes).toEqual([]);
  });
});
