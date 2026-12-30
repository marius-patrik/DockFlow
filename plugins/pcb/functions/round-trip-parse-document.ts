import { parseSexpr } from './parse-sexpr';
import type { SList } from './sexpr';

/**
 * Semantic comparison of two s-expression documents: top-level nodes
 * matched by head + UUID/name, so reordering and reformatting are not
 * differences, while added/removed/changed nodes are named.
 */
export const parseDocument = (text: string): SList => {
  try {
    return parseSexpr(text);
  } catch {
    // .kicad_dru is a sequence of top-level nodes, not one root.
    return parseSexpr(`(document ${text})`);
  }
};
