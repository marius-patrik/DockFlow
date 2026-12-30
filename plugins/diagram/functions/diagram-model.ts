/**
 * Migration barrel: the visual diagram model lives in `plugins/diagram/functions/diagram/`
 * (one function per file — types, generate/parse Mermaid, layout,
 * templates), the first strangler-extracted plugin package
 * (@dockflow/plugin-diagram). Components/panel follow once the
 * shell they import lands in packages/lib.
 */
export { applyDiagramStylePreset } from './diagram/apply-diagram-style-preset';
export { defaultNodeSize } from './diagram/default-node-size';
export { detectDiagramType } from './diagram/detect-diagram-type';
export type { DiagramComment } from './diagram/diagram-comment';
export { DIAGRAM_STYLE_PRESETS } from './diagram/diagram-style-presets';
export { emptyModel } from './diagram/empty-model';
export { generateMermaid } from './diagram/generate-mermaid';
export { layoutModel } from './diagram/layout-model';
export { newNodeId } from './diagram/new-node-id';
export { PALETTE_SHAPES } from './diagram/palette-shapes';
export { parseDiagramComments } from './diagram/parse-diagram-comments';
export { parseMermaid } from './diagram/parse-mermaid';
export { removeDiagramComment } from './diagram/remove-diagram-comment';
export { templatePreviewGeometry } from './diagram/template-preview-geometry';
export type {
  ArrowKind,
  DiagramEdge,
  DiagramNode,
  Direction,
  EdgeLine,
  EdgeRouting,
  ShapeKind,
  VisualModel,
} from './diagram/types';
export { upsertDiagramComment } from './diagram/upsert-diagram-comment';
export { VISUAL_TEMPLATES } from './diagram/visual-templates';
