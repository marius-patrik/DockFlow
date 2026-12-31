import { describe, expect, test } from 'bun:test';
import { createSlideFromLayout } from '../../../packages/client/src/lib/create-slide-from-layout';
import { parseThemeXml } from '../../../packages/client/src/lib/parse-theme-xml';
import { themeToXml } from '../../../packages/client/src/lib/slide-design-theme-to-xml';
import { SLIDE_LAYOUTS } from '../../../plugins/slide/functions/slide-layouts';
import {
  applyLayoutDefToSlide,
  applyMaster,
  applyMasterBackgroundStyle,
  backgroundStyle12,
  createSlideFromLayoutDef,
  deleteLayout,
  deleteMaster,
  deleteUnusedMasters,
  duplicateLayout,
  duplicateMaster,
  ensureHandoutMaster,
  ensureMasters,
  ensureNotesMaster,
  insertLayout,
  insertMaster,
  insertPlaceholder,
  mastersSummary,
  movePlaceholder,
  propagateMaster,
  removePlaceholder,
  renameLayout,
  renameMaster,
  setDefaultStyle,
  setLayoutGallery,
  setMasterPreserve,
  setPlaceholderPrompt,
  updateHandoutMaster,
  withDefaultStyle,
} from '../../../plugins/slide/functions/slide-masters';
import {
  blankDeck,
  makeSlideShape,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

describe('slide masters §12', () => {
  test('legacy deck parses and synthesises default master with 11 layouts', () => {
    const deck = ensureMasters(blankDeck());
    expect(deck.masters).toHaveLength(1);
    expect(deck.masters[0]!.layouts).toHaveLength(11);
    expect(SLIDE_LAYOUTS).toHaveLength(11);
    expect(deck.masters[0]!.bodyStyles).toHaveLength(9);
    expect(slideDeckSchema.parse(JSON.parse(JSON.stringify(deck)))).toBeTruthy();
  });

  test('new built-in layouts create placeholders', () => {
    const deck = blankDeck();
    for (const layout of [
      'content-caption',
      'title-vertical-text',
      'vertical-title-text',
    ] as const) {
      const slide = createSlideFromLayout(layout, deck);
      expect(slide.shapes.some((s) => s.role === 'title')).toBe(true);
      expect(slide.shapes.length).toBeGreaterThan(1);
    }
    const comparison = createSlideFromLayout('comparison', deck);
    expect(comparison.shapes.filter((s) => s.role === 'body')).toHaveLength(4);
  });

  test('master CRUD, preserve, delete-unused, apply to selected', () => {
    let deck = ensureMasters(blankDeck());
    const first = deck.masters[0]!.id;
    deck = insertMaster(deck, 'Second');
    expect(deck.masters).toHaveLength(2);
    const second = deck.activeMasterId;
    deck = renameMaster(deck, second, 'Renamed');
    expect(deck.masters[1]!.name).toBe('Renamed');
    deck = duplicateMaster(deck, second);
    expect(deck.masters).toHaveLength(3);
    deck = setMasterPreserve(deck, second, true);
    deck = deleteMaster(deck, second);
    expect(deck.masters.some((m) => m.id === second)).toBe(true);
    deck = applyMaster(deck, first, [deck.slides[0]!.id]);
    expect(deck.slides[0]!.masterId).toBe(first);
    deck = deleteUnusedMasters(deck);
    expect(deck.masters.map((m) => m.id)).toContain(first);
    expect(deck.masters.map((m) => m.id)).toContain(second);
    expect(mastersSummary(deck).masters.length).toBe(deck.masters.length);
  });

  test('layout CRUD, gallery toggle, placeholder editing', () => {
    let deck = ensureMasters(blankDeck());
    const masterId = deck.masters[0]!.id;
    deck = insertLayout(deck, masterId, 'My layout');
    const layout = deck.masters[0]!.layouts.at(-1);
    if (!layout) throw new Error('layout missing');
    deck = renameLayout(deck, masterId, layout.id, 'Hero');
    deck = setLayoutGallery(deck, masterId, layout.id, false);
    deck = insertPlaceholder(deck, masterId, layout.id, 'picture');
    deck = insertPlaceholder(deck, masterId, layout.id, 'chart');
    let current = deck.masters[0]!.layouts.find((l) => l.id === layout.id);
    expect(current?.name).toBe('Hero');
    expect(current?.showInGallery).toBe(false);
    expect(current?.placeholders.some((p) => p.type === 'picture')).toBe(true);
    const picture = current?.placeholders.find((p) => p.type === 'picture');
    if (!picture) throw new Error('picture placeholder missing');
    deck = setPlaceholderPrompt(deck, masterId, layout.id, picture.id, 'Drop hero image');
    deck = movePlaceholder(deck, masterId, layout.id, picture.id, { x: 1, y: 2, w: 5, h: 3 });
    current = deck.masters[0]!.layouts.find((l) => l.id === layout.id);
    expect(current?.placeholders.find((p) => p.id === picture.id)?.prompt).toBe('Drop hero image');
    expect(current?.placeholders.find((p) => p.id === picture.id)?.x).toBe(1);
    deck = removePlaceholder(deck, masterId, layout.id, picture.id);
    deck = duplicateLayout(deck, masterId, layout.id);
    expect(deck.masters[0]!.layouts.at(-1)?.name).toBe('Hero copy');
    deck = deleteLayout(deck, masterId, layout.id);
    expect(deck.masters[0]!.layouts.some((l) => l.id === layout.id)).toBe(false);
  });

  test('create from custom layout and reflow without data loss', () => {
    let deck = ensureMasters(blankDeck());
    const masterId = deck.masters[0]!.id;
    deck = insertLayout(deck, masterId, 'One body');
    const layoutId = deck.masters[0]!.layouts.at(-1)?.id ?? '';
    const fresh = createSlideFromLayoutDef(deck, masterId, layoutId);
    expect(fresh.layoutId).toBe(layoutId);
    expect(fresh.shapes.some((s) => s.role === 'title')).toBe(true);
    deck = {
      ...deck,
      slides: [
        {
          ...deck.slides[0]!,
          shapes: [
            makeSlideShape({
              kind: 'text',
              role: 'title',
              text: 'Keep title',
              x: 0,
              y: 0,
              w: 5,
              h: 1,
            }),
            makeSlideShape({
              kind: 'text',
              role: 'body',
              text: 'Body one',
              x: 0,
              y: 2,
              w: 5,
              h: 1,
            }),
            makeSlideShape({
              kind: 'text',
              role: 'body',
              text: 'Surplus body',
              x: 0,
              y: 3,
              w: 5,
              h: 1,
            }),
            makeSlideShape({
              kind: 'rect',
              role: 'none',
              text: 'Free shape',
              x: 1,
              y: 4,
              w: 2,
              h: 1,
            }),
          ],
        },
      ],
    };
    deck = applyLayoutDefToSlide(deck, 0, masterId, layoutId);
    const texts = deck.slides[0]!.shapes.map((s) => s.text);
    expect(texts).toContain('Keep title');
    expect(texts).toContain('Body one');
    expect(texts).toContain('Surplus body');
    expect(texts).toContain('Free shape');
  });

  test('propagation, background styles 1-12, defaults, handout/notes', () => {
    let deck = ensureMasters(blankDeck());
    const masterId = deck.masters[0]!.id;
    deck = applyMaster(deck, masterId, null);
    deck = {
      ...deck,
      masters: deck.masters.map((m) => ({
        ...m,
        titleStyle: { ...m.titleStyle, color: '#123456', fontFamily: 'Georgia' },
        shapes: [
          makeSlideShape({
            kind: 'rect',
            name: 'Master band',
            x: 0,
            y: 7,
            w: 13.333,
            h: 0.5,
            fill: '#123456',
          }),
        ],
      })),
    };
    deck = propagateMaster(deck, masterId);
    expect(deck.slides[0]!.shapes.some((s) => s.backgroundGraphic)).toBe(true);
    expect(deck.slides[0]!.shapes.find((s) => s.role === 'title')?.color).toBe('#123456');
    for (let style = 1; style <= 12; style++)
      expect(backgroundStyle12(deck.theme, style).kind).toBeTruthy();
    deck = applyMasterBackgroundStyle(deck, masterId, 9);
    expect(deck.slides[0]!.backgroundFill.kind).toBe('gradient');
    const source = makeSlideShape({ kind: 'rect', fill: '#ff0000', lineColor: '#00ff00' });
    deck = setDefaultStyle(deck, masterId, 'shape', source);
    const styled = withDefaultStyle(
      deck,
      masterId,
      makeSlideShape({ kind: 'rect', fill: '#0000ff' }),
    );
    expect(styled.fill).toBe('#ff0000');
    deck = ensureNotesMaster(ensureHandoutMaster(deck));
    expect(deck.handoutMaster.placeholders.map((p) => p.type)).toEqual([
      'date',
      'footer',
      'slideNumber',
    ]);
    expect(deck.notesMaster.placeholders.some((p) => p.prompt === 'Slide image')).toBe(true);
    deck = updateHandoutMaster(deck, { slidesPerPage: 4 });
    expect(deck.handoutMaster.slidesPerPage).toBe(4);
  });

  test('theme XML round-trips script fonts', () => {
    const deck = blankDeck();
    const theme = {
      ...deck.theme,
      headingFontEa: 'Microsoft YaHei',
      bodyFontEa: 'DengXian',
      headingFontCs: 'Traditional Arabic',
      bodyFontCs: 'Arial',
    };
    const parsed = parseThemeXml(themeToXml(theme));
    expect(parsed.headingFontEa).toBe('Microsoft YaHei');
    expect(parsed.bodyFontCs).toBe('Arial');
  });
});
