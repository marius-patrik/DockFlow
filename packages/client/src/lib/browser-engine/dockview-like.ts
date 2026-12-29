export interface DockviewLike {
  getPanel: (
    id: string,
  ) => { api: { setActive: () => void; setTitle: (t: string) => void } } | undefined;
  addPanel: (options: Record<string, unknown>) => unknown;
  activePanel?: unknown;
  panels: { id: string }[];
}
