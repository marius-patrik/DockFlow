/**
 * Migration barrel: the visual diagram model lives in `src/lib/diagram/`
 * (one function per file — types, generate/parse Mermaid, layout,
 * templates). Importers keep using `@/lib/diagram-model`.
 */
export {
  applyDiagramCommentChange,
  type DiagramCommentChange,
} from './diagram/apply-comment-change';
export { applyDiagramStylePreset } from './diagram/apply-style-preset';
export { defaultNodeSize } from './diagram/default-node-size';
export { detectDiagramType } from './diagram/detect-diagram-type';
export { emptyModel } from './diagram/empty-model';
export { generateMermaid } from './diagram/generate-mermaid';
export { layoutModel } from './diagram/layout-model';
export { newNodeId } from './diagram/new-node-id';
export { PALETTE_SHAPES } from './diagram/palette-shapes';
export { parseMermaid } from './diagram/parse-mermaid';
export { DIAGRAM_STYLE_PRESETS, type DiagramStylePreset } from './diagram/style-presets';
export { diagramTemplatePreview, type TemplatePreview } from './diagram/template-preview';
export type {
  ArrowKind,
  DiagramComment,
  DiagramEdge,
  DiagramNode,
  Direction,
  EdgeLine,
  EdgeRouting,
  ShapeKind,
  VisualModel,
} from './diagram/types';
export { VISUAL_TEMPLATES } from './diagram/visual-templates';
