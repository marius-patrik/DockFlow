/**
 * Migration barrel: the visual diagram model lives in `src/lib/diagram/`
 * (one function per file — types, generate/parse Mermaid, layout,
 * templates). Importers keep using `@/lib/diagram-model`.
 */
export { defaultNodeSize } from './diagram/default-node-size';
export { detectDiagramType } from './diagram/detect-diagram-type';
export { emptyModel } from './diagram/empty-model';
export { fitGroups } from './diagram/fit-groups';
export { generateMermaid } from './diagram/generate-mermaid';
export { layoutModel } from './diagram/layout-model';
export { newNodeId } from './diagram/new-node-id';
export { PALETTE_SHAPES } from './diagram/palette-shapes';
export { parseMermaid } from './diagram/parse-mermaid';
export type {
  ArrowKind,
  DiagramEdge,
  DiagramNode,
  Direction,
  EdgeLine,
  EdgeRouting,
  ParseResult,
  ShapeKind,
  VisualModel,
} from './diagram/types';
export { VISUAL_TEMPLATES } from './diagram/visual-templates';
