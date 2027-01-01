import { describe, expect, test } from 'bun:test';
import {
  COMMIT_GRAPH_TOKENS,
  commitGraphGeometry,
  commitGraphSegments,
  laneCenterX,
} from '../../../plugins/git/functions/git/commit-graph-geometry';
import { commitGraphLanes } from '../../../plugins/git/functions/git/commit-graph-lanes';

const mergeHistory = [
  { hash: 'm', parents: ['a', 'b'] },
  { hash: 'b', parents: ['base'] },
  { hash: 'a', parents: ['base'] },
  { hash: 'base', parents: [] },
];

describe('commit graph geometry', () => {
  test('dot centre equals lane line centre for every lane', () => {
    const geometry = commitGraphGeometry(3);
    for (const lane of [0, 1, 2]) {
      const row = {
        hash: 'x',
        lane,
        hasIncoming: true,
        throughLanes: [],
        parentLane: lane,
        mergeLanes: [],
        laneCount: 3,
      };
      const segments = commitGraphSegments(row, geometry);
      expect(segments.dot.left + segments.dot.size / 2).toBe(laneCenterX(geometry, lane));
      for (const line of segments.verticals) {
        expect(line.left + geometry.lineWidth / 2).toBe(laneCenterX(geometry, lane));
      }
    }
  });

  test('dot is centred on the message line, not the two-line row', () => {
    const geometry = commitGraphGeometry(1);
    expect(geometry.dotCenterY).toBe(
      COMMIT_GRAPH_TOKENS.rowPaddingY + COMMIT_GRAPH_TOKENS.messageLineHeight / 2,
    );
    expect(geometry.dotCenterY).not.toBe(geometry.rowHeight / 2);
  });

  test('linear history: no incoming on the tip, continuous verticals after', () => {
    const rows = commitGraphLanes([
      { hash: 'c', parents: ['b'] },
      { hash: 'b', parents: ['a'] },
      { hash: 'a', parents: [] },
    ]);
    const geometry = commitGraphGeometry(1);
    const [tip, middle, root] = rows.map((row) => commitGraphSegments(row, geometry));
    // Tip: only the outgoing half below the dot.
    expect(tip?.verticals).toEqual([
      { lane: 0, left: 5, top: geometry.dotCenterY, bottom: geometry.rowHeight },
    ]);
    // Middle: incoming meets outgoing at the dot, edges touch row boundaries.
    expect(middle?.verticals.map((line) => [line.top, line.bottom])).toEqual([
      [0, geometry.dotCenterY],
      [geometry.dotCenterY, geometry.rowHeight],
    ]);
    // Root: incoming only, nothing dangles below.
    expect(root?.verticals.map((line) => [line.top, line.bottom])).toEqual([
      [0, geometry.dotCenterY],
    ]);
  });

  test('merge parent gets a diagonal from the dot to the lane centre at the row edge', () => {
    const rows = commitGraphLanes(mergeHistory);
    const geometry = commitGraphGeometry(2);
    const merge = commitGraphSegments(rows[0]!, geometry);
    expect(merge.diagonals).toEqual([
      {
        fromLane: 0,
        toLane: 1,
        x1: laneCenterX(geometry, 0),
        y1: geometry.dotCenterY,
        x2: laneCenterX(geometry, 1),
        y2: geometry.rowHeight,
      },
    ]);
    // No floating vertical stub in the fresh merge lane.
    expect(merge.verticals.some((line) => line.lane === 1)).toBe(false);
    // The next row continues that lane from its top edge.
    const next = commitGraphSegments(rows[1]!, geometry);
    expect(next.verticals.some((line) => line.lane === 1 && line.top === 0)).toBe(true);
  });

  test('parent already expected in another lane converges diagonally', () => {
    const rows = commitGraphLanes(mergeHistory);
    const geometry = commitGraphGeometry(2);
    // Row 'a' (lane 0) has first parent 'base' already expected in lane 1.
    const converging = commitGraphSegments(rows[2]!, geometry);
    expect(converging.diagonals).toEqual([
      {
        fromLane: 0,
        toLane: 1,
        x1: laneCenterX(geometry, 0),
        y1: geometry.dotCenterY,
        x2: laneCenterX(geometry, 1),
        y2: geometry.rowHeight,
      },
    ]);
    // The target lane also runs through the full row.
    expect(
      converging.verticals.some(
        (line) => line.lane === 1 && line.top === 0 && line.bottom === geometry.rowHeight,
      ),
    ).toBe(true);
  });

  test('gutter is capped so text keeps a readable width; lanes compress instead', () => {
    for (const laneCount of [1, 7, 14, 40]) {
      const geometry = commitGraphGeometry(laneCount);
      expect(geometry.gutterWidth).toBeLessThanOrEqual(COMMIT_GRAPH_TOKENS.maxGutterWidth);
      expect(geometry.gutterWidth).toBeCloseTo(geometry.laneWidth * laneCount);
      expect(geometry.dotSize).toBeGreaterThanOrEqual(4);
    }
    expect(commitGraphGeometry(1).laneWidth).toBe(COMMIT_GRAPH_TOKENS.laneWidth);
  });
});
