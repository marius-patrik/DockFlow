/**
 * Artboard rotation (parity §2): artboards stay axis-aligned, so rotating
 * one is expressed as an artwork transform with an explicit status.
 * Artwork whose bounds centre lies on the board rotates about the board
 * centre; quarter turns also swap the board's width/height about that
 * centre, other angles leave the board rectangle unchanged (rotated
 * artwork may overflow it). Locked artwork is skipped and named.
 * Pure, shared client/server.
 */

import {
  nodeBounds,
  type VectorDocument,
} from './model';
import {
  rotateMatrix,
  transformNode,
} from './path-ops';
export type ArtboardRotationRefusal = 'artboard-not-found' | 'invalid-angle' | 'zero-rotation';

export interface ArtboardRotationResult {
  document: VectorDocument;
  /** Angle actually applied, normalised to (-180, 180]. */
  angle: number;
  /** True when a quarter turn swapped the board's width/height. */
  boardSwapped: boolean;
  /** Top-level node ids rotated with the board. */
  rotatedNodeIds: string[];
  /** On-board node ids left in place because they are locked. */
  skippedLockedNodeIds: string[];
  /** Human-readable status naming exactly what happened. */
  status: string;
  refusal: ArtboardRotationRefusal | null;
}

/** Normalise degrees to (-180, 180]; null for non-finite input. */
export function normalizeRotationAngle(angle: number): number | null {
  if (!Number.isFinite(angle)) return null;
  const wrapped = ((angle % 360) + 360) % 360;
  return wrapped > 180 ? wrapped - 360 : wrapped;
}

const isQuarterTurn = (angle: number): boolean => Math.abs(Math.abs(angle) - 90) < 1e-9;

/**
 * Rotate an artboard by `angle` degrees as an artwork transform.
 * Fail-closed: a refusal returns the input document untouched.
 */
export function rotateArtboard(
  doc: VectorDocument,
  artboardId: string,
  angle: number,
): ArtboardRotationResult {
  const board = doc.artboards.find((b) => b.id === artboardId);
  const normalized = normalizeRotationAngle(angle);
  const refused = (refusal: ArtboardRotationRefusal, status: string): ArtboardRotationResult => ({
    document: doc,
    angle: normalized ?? 0,
    boardSwapped: false,
    rotatedNodeIds: [],
    skippedLockedNodeIds: [],
    status,
    refusal,
  });
  if (!board) return refused('artboard-not-found', `No artboard ${artboardId}.`);
  if (normalized === null) return refused('invalid-angle', 'Rotation angle must be finite.');
  if (normalized === 0) return refused('zero-rotation', 'Rotation angle is zero.');

  const centre = { x: board.x + board.width / 2, y: board.y + board.height / 2 };
  const matrix = rotateMatrix(normalized, centre);
  const rotatedNodeIds: string[] = [];
  const skippedLockedNodeIds: string[] = [];
  const nodes = doc.nodes.map((node) => {
    const bounds = nodeBounds(node);
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    const onBoard =
      cx >= board.x && cx <= board.x + board.width && cy >= board.y && cy <= board.y + board.height;
    if (!onBoard) return node;
    if (node.locked) {
      skippedLockedNodeIds.push(node.id);
      return node;
    }
    rotatedNodeIds.push(node.id);
    return transformNode(node, matrix);
  });

  const boardSwapped = isQuarterTurn(normalized);
  const artboards = doc.artboards.map((b) =>
    b.id === board.id && boardSwapped
      ? {
          ...b,
          x: centre.x - board.height / 2,
          y: centre.y - board.width / 2,
          width: board.height,
          height: board.width,
        }
      : b,
  );

  const parts = [
    `Rotated ${rotatedNodeIds.length} object${rotatedNodeIds.length === 1 ? '' : 's'} on ${board.name} by ${normalized}° about its centre`,
    boardSwapped
      ? 'artboard width/height swapped'
      : 'artboard stays axis-aligned, artwork may overflow it',
  ];
  if (skippedLockedNodeIds.length > 0) {
    parts.push(`${skippedLockedNodeIds.length} locked object(s) left in place`);
  }
  return {
    document: { ...doc, artboards, nodes },
    angle: normalized,
    boardSwapped,
    rotatedNodeIds,
    skippedLockedNodeIds,
    status: `${parts.join('; ')}.`,
    refusal: null,
  };
}
