/**
 * Visual diagram model + bidirectional Mermaid (flowchart subset) sync.
 *
 * The persisted source of truth stays the Mermaid `code` string (localStorage
 * + the Postgres `diagrams` table, which has only name/code columns — no JSON
 * column, and no migration). Everything Mermaid can express (shapes, labels,
 * subgraphs, edge labels/styles, node fill/stroke/text colour via `style`,
 * edge stroke via `linkStyle`) is generated as real Mermaid syntax. What it
 * cannot express (node positions/sizes, actor/note shapes, font size, edge
 * routing, dotted-vs-dashed, handle sides) rides in one trailing comment:
 *
 *   %% dockflow:visual {"v":1,"n":{"A":[x,y,w,h]},...}
 *
 * Mermaid ignores `%%` comments, so the code stays valid everywhere and the
 * visual layout survives the existing local + server persistence unchanged.
 *
 * Parsing covers the flowchart/graph subset: directions, node shapes
 * [] () ([]) [[]] [( )] (()) {} {{}} [/ /] [\ \] [/ \] [\ /] >], edges
 * --> --- -.-> -.- ==> === <--> --o --x (plus `-- label -->` and `-->|label|`
 * forms, chains and `A & B --> C`), subgraphs (nested), classDef/class/:::,
 * style and linkStyle lines. Anything else (click handlers, init directives,
 * frontmatter, comments, unrecognised lines) is kept verbatim in
 * `extraLines` and re-emitted on generate, so toggling/editing visually never
 * silently destroys code; the parser reports those lines as warnings.
 * Non-flowchart diagram types (sequence, class, ER, …) parse as
 * `{ kind: 'other' }` and stay code+preview only.
 */

export type ShapeKind =
  | 'rect'
  | 'rounded'
  | 'stadium'
  | 'subroutine'
  | 'database'
  | 'circle'
  | 'diamond'
  | 'hexagon'
  | 'parallelogram'
  | 'parallelogram-alt'
  | 'trapezoid'
  | 'trapezoid-alt'
  | 'asymmetric'
  | 'actor'
  | 'note'
  | 'group';

export type Direction = 'TD' | 'TB' | 'LR' | 'RL' | 'BT';
export type EdgeLine = 'solid' | 'dashed' | 'dotted';
export type ArrowKind = 'none' | 'arrow' | 'both' | 'circle' | 'cross';
export type EdgeRouting = 'bezier' | 'straight' | 'step' | 'smoothstep';

export interface DiagramNode {
  id: string;
  label: string;
  shape: ShapeKind;
  /** Position relative to parent group when parentId is set, else absolute. */
  x: number;
  y: number;
  width: number;
  height: number;
  parentId?: string | undefined;
  fill?: string | undefined;
  stroke?: string | undefined;
  textColor?: string | undefined;
  fontSize?: number | undefined;
}

export interface DiagramEdge {
  id: string;
  source: string;
  target: string;
  label?: string | undefined;
  line: EdgeLine;
  arrow: ArrowKind;
  routing: EdgeRouting;
  stroke?: string | undefined;
  strokeWidth?: number | undefined;
  sourceHandle?: string | undefined;
  targetHandle?: string | undefined;
}

/** A review comment on the diagram, optionally anchored to one node.
 * Rides in the visual-metadata comment, so it persists with the code
 * string locally and in Postgres with no schema change. */
export interface DiagramComment {
  id: string;
  text: string;
  /** Node the comment is anchored to; absent = whole diagram. */
  nodeId?: string | undefined;
  /** ISO timestamp the comment was added. */
  createdAt: string;
  resolved?: boolean | undefined;
}

export interface VisualModel {
  direction: Direction;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  /** Unparsed lines preserved verbatim (frontmatter, click, comments, …). */
  extraLines: string[];
  comments?: DiagramComment[] | undefined;
}

export type ParseResult =
  | { kind: 'flowchart'; model: VisualModel; warnings: string[] }
  | { kind: 'other'; diagramType: string };
