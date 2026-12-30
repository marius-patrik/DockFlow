export const DIAGRAM_VISUAL_CSS = `
.diagram-visual .react-flow {
  --xy-background-color: transparent;
  --xy-background-pattern-dots-color-default: var(--border);
  --xy-edge-stroke-default: var(--muted-foreground);
  --xy-edge-stroke-selected-default: var(--ring);
  --xy-connectionline-stroke-default: var(--ring);
  --xy-controls-button-background-color-default: var(--popover);
  --xy-controls-button-background-color-hover-default: var(--muted);
  --xy-controls-button-color-default: var(--foreground);
  --xy-controls-button-border-color-default: var(--border);
  --xy-minimap-background-color-default: var(--popover);
  --xy-attribution-background-color-default: transparent;
  --diagram-attribution-font-size: 10px;
}
/* Attribution stays visible: hiding it (proOptions.hideAttribution) is
   reserved for React Flow Pro subscribers. Keep it small and quiet. */
.diagram-visual .react-flow__attribution {
  color: var(--muted-foreground);
  font-size: var(--diagram-attribution-font-size);
  opacity: 0.6;
  padding: 1px 4px;
}
.diagram-visual .diagram-handle {
  width: 9px; height: 9px; border-radius: 9999px;
  background: var(--background); border: 1.5px solid var(--ring);
  opacity: 0; transition: opacity 120ms ease;
}
.diagram-visual .react-flow__node:hover .diagram-handle,
.diagram-visual .react-flow__node.selected .diagram-handle,
.diagram-visual .react-flow__handle.connectingto,
.diagram-visual .react-flow__handle.connectingfrom { opacity: 1; }
.diagram-visual .react-flow__node { outline: none; }
.diagram-visual .react-flow__selection {
  background: color-mix(in oklch, var(--ring) 12%, transparent);
  border: 1px solid var(--ring);
}
`;
