import { describe, expect, test } from 'bun:test';
import { buildPhotoAlbumDeck } from '../../../packages/client/src/lib/build-photo-album-deck';
import { clipRect } from '../../../packages/client/src/lib/clip-rect';
import { drawnTableShape } from '../../../packages/client/src/lib/drawn-table-shape';
import { eraseNearestDivider } from '../../../packages/client/src/lib/erase-nearest-divider';
import { evaluateSheetCells } from '../../../packages/client/src/lib/evaluate-sheet-cells';
import { fitPictureSize } from '../../../packages/client/src/lib/fit-picture-size';
import { makeEmbeddedSheetShape } from '../../../packages/client/src/lib/make-embedded-sheet-shape';
import { makeIconPicture } from '../../../packages/client/src/lib/make-icon-picture';
import { makeInsertTable } from '../../../packages/client/src/lib/make-insert-table';
import { makePicturePlaceholder } from '../../../packages/client/src/lib/make-picture-placeholder';
import { parseOnlinePictureResults } from '../../../packages/client/src/lib/parse-online-picture-results';
import { replacePicture } from '../../../packages/client/src/lib/replace-picture';
import { searchStockImages } from '../../../packages/client/src/lib/search-stock-images';
import { STOCK_IMAGES } from '../../../packages/client/src/lib/slide-insert';
import { blankDeck } from '../../../packages/client/src/lib/slide-model';

const deck = blankDeck();

describe('slide insert tables', () => {
  test('grid/dialog table is sized and clamped', () => {
    const table = makeInsertTable(4, 3, deck);
    expect(table.table?.rows).toHaveLength(4);
    expect(table.table?.rows[0]).toEqual(['Header 1', 'Header 2', 'Header 3']);
    expect(makeInsertTable(999, 999, deck).table?.rows).toHaveLength(50);
    expect(makeInsertTable(1, 1, deck).x).toBeGreaterThan(0);
  });

  test('drawn table keeps unequal geometry; eraser drops nearest', () => {
    const shape = drawnTableShape({ x: 1, y: 1, w: 6, h: 3 }, [0.25, 0.75], [0.5]);
    expect(shape.table?.colWidthsIn).toEqual([1.5, 3, 1.5]);
    expect(shape.table?.rowHeightsIn).toEqual([1.5, 1.5]);
    expect(shape.table?.rows).toHaveLength(2);
    expect(eraseNearestDivider([0.25, 0.75], 0.7)).toEqual([0.25]);
    expect(eraseNearestDivider([], 0.5)).toEqual([]);
  });

  test('embedded sheet formulas evaluate', () => {
    const sheet = makeEmbeddedSheetShape(deck);
    expect(sheet.table?.embeddedSheet).toBe(true);
    const display = evaluateSheetCells(sheet.table?.rows ?? []);
    expect(display[1]![3]).toBe('30');
    expect(display[4]![3]).toBe('49');
    expect(
      evaluateSheetCells([['2', '4', '=AVERAGE(A1:B1)', '=A1*B1+1', '=MAX(A1:B1)']])[0],
    ).toEqual(['2', '4', '3', '9', '4']);
  });
});

describe('slide insert pictures', () => {
  test('fit keeps aspect and cascades', () => {
    const wide = fitPictureSize({ w: 1600, h: 900 }, deck);
    expect(wide.w / wide.h).toBeCloseTo(16 / 9, 5);
    expect(wide.w).toBeLessThanOrEqual(deck.widthIn - 1.4 + 0.001);
    const second = fitPictureSize({ w: 1600, h: 900 }, deck, 1);
    expect(second.x).toBeGreaterThan(wide.x);
    const tall = fitPictureSize({ w: 600, h: 1200 }, deck);
    expect(tall.h).toBeLessThanOrEqual(deck.heightIn - 1.4 + 0.001);
  });

  test('stock catalogue searches by keyword and category', () => {
    const stockImagesIds = STOCK_IMAGES.map((entry) => entry.id);
    expect(new Set(stockImagesIds).size).toBe(stockImagesIds.length);
    expect([...stockImagesIds].sort()).toEqual([
      'abstract-orbit',
      'abstract-waves',
      'circuit-grid',
      'city-bars',
      'forest-leaf',
      'growth-chart',
      'leaf-light',
      'mountain-dawn',
      'ocean-waves',
      'orbit-tech',
      'sunset-hills',
      'team-grid',
    ]);
    expect(searchStockImages('mountain')[0]?.id).toBe('mountain-dawn');
    expect(searchStockImages('', 'Nature').every((i) => i.category === 'Nature')).toBe(true);
    expect(searchStockImages('zzzz')).toHaveLength(0);
    expect(STOCK_IMAGES[0]!.dataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);
  });

  test('icons, placeholder and replace keep format', () => {
    expect(makeIconPicture('star', deck)?.kind).toBe('image');
    expect(makeIconPicture('nope', deck)).toBeNull();
    const placeholder = makePicturePlaceholder(deck);
    expect(placeholder.picturePlaceholder).toBe(true);
    const cropped = { ...placeholder, cropLeftPct: 20, frameShape: 'oval' as const, x: 2 };
    const replaced = replacePicture(cropped, 'data:image/png;base64,AA==', 'photo.png');
    expect(replaced.picturePlaceholder).toBe(false);
    expect(replaced.cropLeftPct).toBe(20);
    expect(replaced.frameShape).toBe('oval');
    expect(replaced.x).toBe(2);
  });

  test('online results parse Openverse shape, junk tolerated', () => {
    const results = parseOnlinePictureResults({
      results: [
        {
          id: '1',
          title: 'Cat',
          url: 'https://example.com/cat.jpg',
          thumbnail: 'https://example.com/cat-thumb.jpg',
          creator: 'Ada',
          license: 'by',
          license_version: '4.0',
          width: 1200,
          height: 900,
        },
        { id: '2', url: 'http://insecure.example.com/x.jpg' },
        null,
      ],
    });
    expect(results).toHaveLength(1);
    expect(results[0]!.licence).toBe('CC BY 4.0');
    expect(parseOnlinePictureResults(null)).toEqual([]);
    expect(parseOnlinePictureResults({})).toEqual([]);
  });

  test('clip rect converts drag fractions to pixels', () => {
    expect(clipRect({ w: 1000, h: 500 }, { x0: 0.1, y0: 0.2, x1: 0.6, y1: 0.8 })).toEqual({
      x: 100,
      y: 100,
      w: 500,
      h: 300,
    });
    expect(clipRect({ w: 100, h: 100 }, { x0: 0.9, y0: 0.9, x1: 0.1, y1: 0.1 }).w).toBe(80);
  });
});

describe('photo album', () => {
  test('builds title + laid-out slides with captions and corrections', () => {
    const image = (caption: string) => ({
      dataUrl: 'data:image/png;base64,AA==',
      caption,
      rotation: 90,
      brightness: 10,
      contrast: -5,
      grayscale: true,
    });
    const album = buildPhotoAlbumDeck([image('One'), image('Two'), image('Three')], {
      title: 'Trip',
      perSlide: 2,
      frameShape: 'oval',
      captions: true,
    });
    expect(album.title).toBe('Trip');
    expect(album.slides).toHaveLength(3);
    const first = album.slides[1]!.shapes.filter((s) => s.kind === 'image');
    expect(first).toHaveLength(2);
    expect(first[0]!.frameShape).toBe('oval');
    expect(first[0]!.imageGrayscale).toBe(true);
    expect(first[0]!.rotation).toBe(90);
    expect(album.slides[1]!.shapes.some((s) => s.text === 'One')).toBe(true);
    expect(
      buildPhotoAlbumDeck([], {
        title: '',
        perSlide: 1,
        frameShape: 'rect',
        captions: false,
      }).slides,
    ).toHaveLength(1);
  });
});
