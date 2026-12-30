import { describe, expect, test } from 'bun:test';
import { normalizeViewSettings } from '@dockflow/plugin-slide/functions/normalize-view-settings';
import { viewCatalogue } from '@dockflow/plugin-slide/functions/view-catalogue';
import { addGuide } from '../../../packages/client/src/lib/add-guide';
import { addSection } from '../../../packages/client/src/lib/add-section';
import { clampZoom } from '../../../packages/client/src/lib/clamp-zoom';
import { collapseAllOutline } from '../../../packages/client/src/lib/collapse-all-outline';
import { collapseAllSections } from '../../../packages/client/src/lib/collapse-all-sections';
import { deleteGuide } from '../../../packages/client/src/lib/delete-guide';
import { fitZoomPercent } from '../../../packages/client/src/lib/fit-zoom-percent';
import { grayscaleFilter } from '../../../packages/client/src/lib/grayscale-filter';
import { moveGuide } from '../../../packages/client/src/lib/move-guide';
import { moveSection } from '../../../packages/client/src/lib/move-section';
import { moveSlide } from '../../../packages/client/src/lib/move-slide';
import { normalizeViewSettings } from '../../../packages/client/src/lib/normalize-view-settings';
import { notesPageModel } from '../../../packages/client/src/lib/notes-page-model';
import { outlineDemote } from '../../../packages/client/src/lib/outline-demote';
import { outlineLines } from '../../../packages/client/src/lib/outline-lines';
import { outlinePromote } from '../../../packages/client/src/lib/outline-promote';
import { readingViewModel } from '../../../packages/client/src/lib/reading-view-model';
import { recolourGuide } from '../../../packages/client/src/lib/recolour-guide';
import { removeSection } from '../../../packages/client/src/lib/remove-section';
import { renameSection } from '../../../packages/client/src/lib/rename-section';
import { sectionList } from '../../../packages/client/src/lib/section-list';
import { setSectionCollapsed } from '../../../packages/client/src/lib/set-section-collapsed';
import { setShapeGrayscale } from '../../../packages/client/src/lib/set-shape-grayscale';
import { snapPoint } from '../../../packages/client/src/lib/snap-point';
import { sorterCells } from '../../../packages/client/src/lib/sorter-cells';
import { statusBarModel } from '../../../packages/client/src/lib/status-bar-model';
import { viewCatalogue } from '../../../packages/client/src/lib/view-catalogue';
import { viewSummary } from '../../../packages/client/src/lib/view-summary';
import { zoomLinks } from '../../../packages/client/src/lib/zoom-links';
import { zoomToSelectionPercent } from '../../../packages/client/src/lib/zoom-to-selection-percent';
import {
  blankDeck,
  blankSlide,
  makeSlideShape,
  slideDeckSchema,
} from '../../../plugins/slide/functions/slide-model';

function deck() {
  const d = blankDeck();
  d.slides = [blankSlide('One'), blankSlide('Two'), blankSlide('Three')];
  d.slides[0]!.section = 'Intro';
  d.slides[1]!.section = 'Intro';
  d.slides[2]!.section = 'Body';
  d.slides[0]!.notes = 'Notes one';
  d.slides[1]!.hidden = true;
  d.slides[0]!.transition = { ...d.slides[0]!.transition, kind: 'fade', advanceAfterMs: 3000 };
  const body = d.slides[0]!.shapes.find((s) => s.role === 'body');
  if (body) {
    body.text = 'First\nSecond';
    body.listLevels = [0, 1];
  }
  return slideDeckSchema.parse(d);
}

describe('slide view engine', () => {
  test('old decks parse with view defaults; catalogue lists modes', () => {
    const d = slideDeckSchema.parse({ slides: [{ id: 'a', shapes: [] }] });
    expect(d.viewSettings.mode).toBe('normal');
    expect(d.viewSettings.guides).toEqual([]);
    expect(viewCatalogue().modes).toContain('outline');
    expect(normalizeViewSettings(undefined).zoomPercent).toBe(100);
    expect(normalizeViewSettings({ zoomPercent: 9999 }).zoomPercent).toBe(100);
  });

  test('outline lines carry levels; promote/demote clamp; collapse hides deeper', () => {
    const d = deck();
    const lines = outlineLines(d).filter((l) => l.slideIndex === 0);
    expect(lines.map((l) => [l.text, l.level])).toEqual([
      ['One', 0],
      ['First', 1],
      ['Second', 2],
    ]);
    const bodyId = lines[2]!.shapeId;
    const promoted = outlinePromote(d, 0, bodyId, 1);
    expect(outlineLines(promoted).find((l) => l.text === 'Second')?.level).toBe(1);
    const demoted = outlineDemote(d, 0, bodyId, 0);
    expect(outlineLines(demoted).find((l) => l.text === 'First')?.level).toBe(2);
    const collapsed = collapseAllOutline(d, true);
    expect(
      outlineLines(collapsed)
        .filter((l) => l.level > 0)
        .every((l) => l.collapsed),
    ).toBe(true);
    expect(collapseAllOutline(collapsed, false).viewSettings.outlineCollapsedLevels).toEqual([]);
  });

  test('moveSlide reorders and clamps', () => {
    const d = deck();
    const moved = moveSlide(d, 0, 2);
    expect(moved.slides.map((s) => s.shapes[0]!.text)).toEqual(['Two', 'Three', 'One']);
    expect(moveSlide(d, 9, 0)).toBe(d);
  });

  test('sorter cells show timing/transition/hidden; notes page and reading models', () => {
    const d = deck();
    const cells = sorterCells(d);
    expect(cells[0]!.hasTransition).toBe(true);
    expect(cells[0]!.timingMs).toBe(3000);
    expect(cells[1]!.hidden).toBe(true);
    expect(notesPageModel(d, 0).notes).toBe('Notes one');
    const reading = readingViewModel(d, 0);
    expect(reading.total).toBe(2);
    expect(reading.next).toBe(2);
    expect(reading.exitKey).toBe('Escape');
  });

  test('guides add/move/recolour/delete; snap hits grid, guide and shape', () => {
    let d = deck();
    d = addGuide(d, 'vertical', 2.5);
    const id = d.viewSettings.guides[0]!.id;
    d = moveGuide(d, id, 3);
    d = recolourGuide(d, id, '#00ff00');
    expect(d.viewSettings.guides[0]).toMatchObject({ positionIn: 3, color: '#00ff00' });
    const snapped = snapPoint(d, 0, 3.02, 0.54);
    expect(snapped.x).toBe(3);
    expect(snapped.snappedX).toBe('guide');
    expect(snapped.y).toBeCloseTo(0.5);
    d = deleteGuide(d, id);
    expect(d.viewSettings.guides).toEqual([]);
  });

  test('zoom clamp, fit and selection math', () => {
    const d = deck();
    expect(clampZoom(5)).toBe(10);
    expect(clampZoom(999)).toBe(400);
    expect(fitZoomPercent(d, 1280, 720)).toBe(100);
    expect(fitZoomPercent(d, 640, 360)).toBe(50);
    expect(zoomToSelectionPercent({ w: 6.6665, h: 3.75 }, 1280, 720)).toBe(200);
  });

  test('grayscale filters per mode/setting; per-object setting persists', () => {
    expect(grayscaleFilter('color', 'grayscale')).toBe('none');
    expect(grayscaleFilter('grayscale', 'automatic')).toBe('grayscale(1)');
    expect(grayscaleFilter('blackAndWhite', 'dontShow')).toBe('opacity(0)');
    expect(grayscaleFilter('grayscale', 'inverseGrayscale')).toContain('invert(1)');
    const d = deck();
    const shapeId = d.slides[0]!.shapes[0]!.id;
    const next = setShapeGrayscale(d, 0, shapeId, 'black');
    expect(next.slides[0]!.shapes[0]!.grayscaleSetting).toBe('black');
    expect(slideDeckSchema.parse(next).slides[0]!.shapes[0]!.grayscaleSetting).toBe('black');
  });

  test('sections add/rename/remove/move/collapse with counts', () => {
    let d = deck();
    expect(sectionList(d).map((s) => [s.name, s.count])).toEqual([
      ['Intro', 2],
      ['Body', 1],
    ]);
    d = addSection(d, 1, 'Middle');
    expect(sectionList(d).map((s) => s.name)).toEqual(['Intro', 'Middle', 'Body']);
    d = renameSection(d, 'Middle', 'Centre');
    expect(sectionList(d)[1]!.name).toBe('Centre');
    d = setSectionCollapsed(d, 'Centre', true);
    expect(sectionList(d)[1]!.collapsed).toBe(true);
    d = collapseAllSections(d, false);
    expect(sectionList(d).every((s) => !s.collapsed)).toBe(true);
    d = moveSection(d, 'Body', -1);
    expect(sectionList(d).map((s) => s.name)).toEqual(['Intro', 'Body', 'Centre']);
    const kept = removeSection(d, 'Centre', false);
    expect(kept.slides).toHaveLength(3);
    const removed = removeSection(d, 'Centre', true);
    expect(removed.slides).toHaveLength(2);
  });

  test('zoom links inventory and status bar / summary', () => {
    const d = deck();
    d.slides[0]!.shapes.push(
      makeSlideShape({ kind: 'rect', linkKind: 'zoomSection', linkTarget: 'Body' }),
    );
    const parsed = slideDeckSchema.parse(d);
    expect(zoomLinks(parsed)).toHaveLength(1);
    expect(zoomLinks(parsed)[0]!.kind).toBe('zoomSection');
    const bar = statusBarModel(parsed, 1);
    expect(bar).toMatchObject({ slide: 2, total: 3, view: 'normal', zoomPercent: 100 });
    const summary = viewSummary(parsed);
    expect(summary.sections).toHaveLength(2);
    expect(summary.zoomLinks).toBe(1);
    expect(summary.hiddenSlides).toBe(1);
  });
});
