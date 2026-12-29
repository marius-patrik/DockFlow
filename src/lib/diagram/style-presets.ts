/** Diagram style presets: one named palette applied to every node,
 * group and edge at once. `default` clears per-node styling back to
 * the theme. Presets are data the user picks from; individual nodes
 * stay editable in the inspector afterwards. */
export interface DiagramStylePreset {
  id: string;
  node: { fill?: string; stroke?: string; textColor?: string };
  group: { fill?: string; stroke?: string; textColor?: string };
  edge: { stroke?: string };
}

export const DIAGRAM_STYLE_PRESETS: DiagramStylePreset[] = [
  { id: 'default', node: {}, group: {}, edge: {} },
  {
    id: 'ocean',
    node: { fill: '#dbeafe', stroke: '#2563eb', textColor: '#1e3a8a' },
    group: { fill: '#eff6ff', stroke: '#93c5fd', textColor: '#1e40af' },
    edge: { stroke: '#2563eb' },
  },
  {
    id: 'forest',
    node: { fill: '#dcfce7', stroke: '#16a34a', textColor: '#14532d' },
    group: { fill: '#f0fdf4', stroke: '#86efac', textColor: '#166534' },
    edge: { stroke: '#16a34a' },
  },
  {
    id: 'sunset',
    node: { fill: '#ffedd5', stroke: '#ea580c', textColor: '#7c2d12' },
    group: { fill: '#fff7ed', stroke: '#fdba74', textColor: '#9a3412' },
    edge: { stroke: '#ea580c' },
  },
  {
    id: 'mono',
    node: { fill: '#f4f4f5', stroke: '#3f3f46', textColor: '#18181b' },
    group: { fill: '#fafafa', stroke: '#a1a1aa', textColor: '#27272a' },
    edge: { stroke: '#52525b' },
  },
  {
    id: 'blueprint',
    node: { fill: '#1e3a8a', stroke: '#93c5fd', textColor: '#eff6ff' },
    group: { fill: '#172554', stroke: '#3b82f6', textColor: '#dbeafe' },
    edge: { stroke: '#60a5fa' },
  },
];
