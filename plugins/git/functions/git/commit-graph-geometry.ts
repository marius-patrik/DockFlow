import type { GraphRow } from './commit-graph-lanes';

/**
 * Canonical commit-graph geometry tokens. Every rendered offset in
 * Source Control's recent-commits graph derives from these values:
 * the dot centre and the lane-line centre are the same x by
 * construction, verticals run edge to edge of the row so adjacent
 * rows connect, and lane changes are diagonal segments ending on
 * the target lane centre at the row's bottom edge, where the next
 * row's incoming/through vertical begins.
 *
 * Row metrics mirror the row markup: py-1.5 (6px) around a text-sm
 * message line (20px) and a text-xs meta line (16px). The dot is
 * centred on the message line, not on the two-line row.
 */
export const COMMIT_GRAPH_TOKENS = {
  laneWidth: 12,
  dotSize: 8,
  lineWidth: 2,
  /** The gutter never grows past this, so text keeps a readable width. */
  maxGutterWidth: 84,
  rowPaddingY: 6,
  messageLineHeight: 20,
  metaLineHeight: 16,
} as const;

export interface CommitGraphGeometry {
  /** Effective lane width; compresses when many lanes share the gutter cap. */
  laneWidth: number;
  dotSize: number;
  lineWidth: number;
  gutterWidth: number;
  rowHeight: number;
  /** Dot centre y within the row, on the message line. */
  dotCenterY: number;
}

export function commitGraphGeometry(laneCount: number): CommitGraphGeometry {
  const count = Math.max(1, laneCount);
  const laneWidth = Math.min(
    COMMIT_GRAPH_TOKENS.laneWidth,
    COMMIT_GRAPH_TOKENS.maxGutterWidth / count,
  );
  const dotSize = Math.min(COMMIT_GRAPH_TOKENS.dotSize, Math.max(4, laneWidth - 4));
  return {
    laneWidth,
    dotSize,
    lineWidth: COMMIT_GRAPH_TOKENS.lineWidth,
    gutterWidth: laneWidth * count,
    rowHeight:
      COMMIT_GRAPH_TOKENS.rowPaddingY * 2 +
      COMMIT_GRAPH_TOKENS.messageLineHeight +
      COMMIT_GRAPH_TOKENS.metaLineHeight,
    dotCenterY: COMMIT_GRAPH_TOKENS.rowPaddingY + COMMIT_GRAPH_TOKENS.messageLineHeight / 2,
  };
}

/** Centre x of a lane; dot and line both centre on this. */
export function laneCenterX(geometry: CommitGraphGeometry, lane: number): number {
  return lane * geometry.laneWidth + geometry.laneWidth / 2;
}

export interface GraphVertical {
  lane: number;
  /** Left edge such that the line centre equals the lane centre. */
  left: number;
  top: number;
  bottom: number;
}

export interface GraphDiagonal {
  fromLane: number;
  toLane: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface GraphSegments {
  verticals: GraphVertical[];
  diagonals: GraphDiagonal[];
  dot: { lane: number; left: number; top: number; size: number };
}

/**
 * Segments for one row. Through lanes run the full row height; the
 * dot lane gets an incoming vertical only when a lane was already
 * waiting for this commit; the first parent continues vertically
 * in its own lane or diagonally into the lane already expecting
 * it; each merge parent gets a diagonal from the dot to that
 * lane's centre at the bottom edge.
 */
export function commitGraphSegments(row: GraphRow, geometry: CommitGraphGeometry): GraphSegments {
  const { rowHeight, dotCenterY, lineWidth } = geometry;
  const vertical = (lane: number, top: number, bottom: number): GraphVertical => ({
    lane,
    left: laneCenterX(geometry, lane) - lineWidth / 2,
    top,
    bottom,
  });
  const diagonal = (toLane: number): GraphDiagonal => ({
    fromLane: row.lane,
    toLane,
    x1: laneCenterX(geometry, row.lane),
    y1: dotCenterY,
    x2: laneCenterX(geometry, toLane),
    y2: rowHeight,
  });

  const verticals: GraphVertical[] = row.throughLanes.map((lane) => vertical(lane, 0, rowHeight));
  if (row.hasIncoming) verticals.push(vertical(row.lane, 0, dotCenterY));

  const diagonals: GraphDiagonal[] = [];
  if (row.parentLane !== null) {
    if (row.parentLane === row.lane) {
      verticals.push(vertical(row.lane, dotCenterY, rowHeight));
    } else {
      diagonals.push(diagonal(row.parentLane));
    }
  }
  for (const lane of row.mergeLanes) {
    if (lane !== row.lane) diagonals.push(diagonal(lane));
  }

  return {
    verticals,
    diagonals,
    dot: {
      lane: row.lane,
      left: laneCenterX(geometry, row.lane) - geometry.dotSize / 2,
      top: dotCenterY - geometry.dotSize / 2,
      size: geometry.dotSize,
    },
  };
}
