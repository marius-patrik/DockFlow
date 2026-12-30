import {
  describe,
  expect,
  test,
} from 'bun:test';
import {
  normalizeRotationAngle,
  rotateArtboard,
} from '../../../plugins/vector/functions/illustrator/artboard-rotation';
import {
  createDocument,
  nodeBounds,
  type VectorNode,
} from '../../../plugins/vector/functions/illustrator/model';
const rect = (id: string, x: number, y: number, locked = false): VectorNode =>
  ({
    kind: 'shape',
    id,
    name: id,
    shape: 'rect',
    x,
    y,
    width: 100,
    height: 50,
    appearance: { opacity: 1, items: [] },
    visible: true,
    locked,
  }) as VectorNode;

// Default board: 800×600 at origin, centre (400, 300).
const docWith = (...nodes: VectorNode[]) => ({ ...createDocument('t'), nodes });

describe('artboard rotation as artwork transform (parity §2)', () => {
  test('quarter turn rotates on-board artwork and swaps board size about centre', () => {
    const doc = docWith(rect('a', 100, 100), rect('off', 2000, 2000));
    const result = rotateArtboard(doc, 'artboard-1', 90);
    expect(result.refusal).toBeNull();
    expect(result.boardSwapped).toBe(true);
    expect(result.rotatedNodeIds).toEqual(['a']);
    const board = result.document.artboards[0];
    expect(board).toMatchObject({ x: 100, y: -100, width: 600, height: 800 });
    // Rect centre (150,125) rotates 90° about (400,300) to (575,50);
    // 100×50 becomes 50×100.
    const b = nodeBounds(result.document.nodes[0] as VectorNode);
    expect(b.x).toBeCloseTo(550);
    expect(b.y).toBeCloseTo(0);
    expect(b.width).toBeCloseTo(50);
    expect(b.height).toBeCloseTo(100);
    // Off-board artwork untouched.
    expect(result.document.nodes[1]).toBe(doc.nodes[1]);
    expect(result.status).toContain('width/height swapped');
  });

  test('non-quarter angle rotates artwork, board rectangle unchanged', () => {
    const doc = docWith(rect('a', 350, 275)); // centre = board centre
    const result = rotateArtboard(doc, 'artboard-1', 45);
    expect(result.refusal).toBeNull();
    expect(result.boardSwapped).toBe(false);
    expect(result.document.artboards[0]).toMatchObject({ x: 0, y: 0, width: 800, height: 600 });
    const b = nodeBounds(result.document.nodes[0] as VectorNode);
    expect(b.x + b.width / 2).toBeCloseTo(400);
    expect(b.y + b.height / 2).toBeCloseTo(300);
    expect(b.width).toBeCloseTo((100 + 50) / Math.SQRT2);
    expect(result.status).toContain('axis-aligned');
  });

  test('half turn keeps board size, artwork flips about centre', () => {
    const doc = docWith(rect('a', 100, 100));
    const result = rotateArtboard(doc, 'artboard-1', 180);
    expect(result.boardSwapped).toBe(false);
    const b = nodeBounds(result.document.nodes[0] as VectorNode);
    expect(b.x).toBeCloseTo(600);
    expect(b.y).toBeCloseTo(450);
    expect(b.width).toBeCloseTo(100);
    expect(b.height).toBeCloseTo(50);
  });

  test('locked on-board artwork is skipped and named in status', () => {
    const doc = docWith(rect('a', 100, 100), rect('pin', 300, 300, true));
    const result = rotateArtboard(doc, 'artboard-1', -90);
    expect(result.rotatedNodeIds).toEqual(['a']);
    expect(result.skippedLockedNodeIds).toEqual(['pin']);
    expect(result.document.nodes[1]).toBe(doc.nodes[1]);
    expect(result.status).toContain('locked');
  });

  test('angle normalisation wraps into (-180, 180]', () => {
    expect(normalizeRotationAngle(450)).toBe(90);
    expect(normalizeRotationAngle(-270)).toBe(90);
    expect(normalizeRotationAngle(180)).toBe(180);
    expect(normalizeRotationAngle(-180)).toBe(180);
    expect(normalizeRotationAngle(Number.NaN)).toBeNull();
    const result = rotateArtboard(docWith(rect('a', 100, 100)), 'artboard-1', 450);
    expect(result.angle).toBe(90);
    expect(result.boardSwapped).toBe(true);
  });

  test('fail-closed named refusals, document untouched', () => {
    const doc = docWith(rect('a', 100, 100));
    expect(rotateArtboard(doc, 'missing', 90).refusal).toBe('artboard-not-found');
    expect(rotateArtboard(doc, 'artboard-1', Number.NaN).refusal).toBe('invalid-angle');
    expect(rotateArtboard(doc, 'artboard-1', Number.POSITIVE_INFINITY).refusal).toBe(
      'invalid-angle',
    );
    expect(rotateArtboard(doc, 'artboard-1', 360).refusal).toBe('zero-rotation');
    expect(rotateArtboard(doc, 'missing', 90).document).toBe(doc);
  });

  test('four quarter turns restore board and artwork bounds', () => {
    let doc = docWith(rect('a', 100, 100));
    for (let i = 0; i < 4; i++) {
      doc = rotateArtboard(doc, 'artboard-1', 90).document;
    }
    expect(doc.artboards[0]).toMatchObject({ x: 0, y: 0, width: 800, height: 600 });
    const b = nodeBounds(doc.nodes[0] as VectorNode);
    expect(b.x).toBeCloseTo(100);
    expect(b.y).toBeCloseTo(100);
    expect(b.width).toBeCloseTo(100);
    expect(b.height).toBeCloseTo(50);
  });
});
