import type { EdgeRouting } from './types';

/** A named, reusable look for a whole diagram. Colours are written into
 * the diagram itself (Mermaid `style`/`linkStyle`), so a preset travels
 * with the diagram and every node stays individually editable after. */
export interface DiagramStylePreset {
  id: string;
  /** Node fill; undefined clears the fill back to the theme. */
  nodeFill?: string | undefined;
  nodeStroke?: string | undefined;
  textColor?: string | undefined;
  groupFill?: string | undefined;
  edgeStroke?: string | undefined;
  routing?: EdgeRouting | undefined;
}

export const DIAGRAM_STYLE_PRESETS: DiagramStylePreset[] = [
  { id: 'theme' },
  {
    id: 'ocean',
    nodeFill: '#0e3a53',
    nodeStroke: '#38bdf8',
    textColor: '#e0f2fe',
    groupFill: '#082f49',
    edgeStroke: '#38bdf8',
    routing: 'smoothstep',
  },
  {
    id: 'forest',
    nodeFill: '#14532d',
    nodeStroke: '#4ade80',
    textColor: '#dcfce7',
    groupFill: '#052e16',
    edgeStroke: '#4ade80',
    routing: 'bezier',
  },
  {
    id: 'sunset',
    nodeFill: '#7c2d12',
    nodeStroke: '#fb923c',
    textColor: '#ffedd5',
    groupFill: '#431407',
    edgeStroke: '#fb923c',
    routing: 'bezier',
  },
  {
    id: 'mono',
    nodeFill: '#262626',
    nodeStroke: '#a3a3a3',
    textColor: '#f5f5f5',
    groupFill: '#171717',
    edgeStroke: '#a3a3a3',
    routing: 'step',
  },
  {
    id: 'blueprint',
    nodeFill: '#1e3a8a',
    nodeStroke: '#93c5fd',
    textColor: '#dbeafe',
    groupFill: '#172554',
    edgeStroke: '#93c5fd',
    routing: 'straight',
  },
];
