import type { SerializedDockview } from 'dockview-react';
import { KNOWN_COMPONENTS, type SerializedNode } from './blob';

/**
 * Drop panels whose component no longer exists (e.g. removed Overview /
 * Components panels in old saved layouts) from a serialized Dockview layout.
 * Returns a pruned copy, or null when nothing recognisable remains.
 */
export function pruneSerializedLayout(layout: unknown): SerializedDockview | null {
  if (!layout || typeof layout !== 'object') return null;
  const source = structuredClone(layout) as {
    grid?: { root?: SerializedNode } | undefined;
    panels?: Record<string, { contentComponent?: string }>;
    floatingGroups?: Array<{
      data?: SerializedNode | undefined;
      grid?: unknown | undefined;
      position?: unknown | undefined;
    }>;
    popoutGroups?: Array<{ data?: SerializedNode | undefined; grid?: unknown | undefined }>;
    /** Secondary area: serialized edge group(s), group.views = panel ids. */
    edgeGroups?: Record<
      string,
      { group?: { views?: string[]; activeView?: string }; [key: string]: unknown } | undefined
    >;
    activeGroup?: string;
  };
  if (!source.panels || typeof source.panels !== 'object') return null;

  // Persisted layouts used panel id 'chat' before the Agent rename.
  if (source.panels.chat && !source.panels.agent) {
    source.panels.agent = source.panels.chat;
    delete source.panels.chat;
  }
  for (const panel of Object.values(source.panels)) {
    if (panel?.contentComponent === 'chat') panel.contentComponent = 'agent';
  }
  const migrateViews = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (Array.isArray(record.views)) {
      record.views = record.views.map((id) => (id === 'chat' ? 'agent' : id));
    }
    if (record.activeView === 'chat') record.activeView = 'agent';
    for (const value of Object.values(record)) migrateViews(value);
  };
  migrateViews(source);
  const kept = new Set<string>();
  for (const [id, panel] of Object.entries(source.panels)) {
    if (panel?.contentComponent && KNOWN_COMPONENTS.has(panel.contentComponent)) {
      kept.add(id);
    } else {
      delete source.panels[id];
    }
  }
  const hasEdgeGroups = Boolean(
    source.edgeGroups && Object.values(source.edgeGroups).some(Boolean),
  );
  // An empty secondary (no panels anywhere) is still a real layout: its
  // size/visibility must survive, so don't bail on zero kept panels.
  if (kept.size === 0 && !hasEdgeGroups) return null;

  // Grid leaves / floating groups hold `views: panelId[]`.
  const pruneNode = (node: SerializedNode | undefined): boolean => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node.data)) {
      node.data = (node.data as SerializedNode[]).filter((child) => pruneNode(child));
      return (node.data as SerializedNode[]).length > 0;
    }
    const leaf = node.data as { views?: string[]; activeView?: string } | undefined;
    if (leaf && Array.isArray(leaf.views)) {
      leaf.views = leaf.views.filter((id) => kept.has(id));
      if (leaf.activeView && !leaf.views.includes(leaf.activeView)) {
        const nextActive = leaf.views[0];
        if (nextActive) leaf.activeView = nextActive;
        else delete leaf.activeView;
      }
      return leaf.views.length > 0;
    }
    return false;
  };

  const rootOk = pruneNode(source.grid?.root);
  if (source.floatingGroups) {
    source.floatingGroups = source.floatingGroups.filter((group) => pruneNode(group.data));
  }
  // Pop-out windows were removed: convert saved popout groups to floating
  // groups so their panels come back in-app instead of a browser window.
  if (source.popoutGroups) {
    const converted = source.popoutGroups
      .filter((group) => pruneNode(group.data))
      .map((group, index) => ({
        data: group.data,
        grid: group.grid,
        position: { left: 120 + index * 32, top: 80 + index * 32, width: 720, height: 480 },
      }));
    source.floatingGroups = [...(source.floatingGroups ?? []), ...converted];
    delete source.popoutGroups;
  }
  // Panels only referenced by pruned-away groups would break fromJSON.
  const referenced = new Set<string>();
  const collect = (node: SerializedNode | undefined) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.data)) {
      for (const child of node.data as SerializedNode[]) collect(child);
      return;
    }
    const leaf = node.data as { views?: string[] } | undefined;
    for (const id of leaf?.views ?? []) referenced.add(id);
  };
  collect(source.grid?.root);
  for (const group of source.floatingGroups ?? []) collect(group.data);
  // Edge groups reference panels the same way; prune unknown views but
  // keep the entry itself (empty secondary retains size/visibility).
  for (const entry of Object.values(source.edgeGroups ?? {})) {
    const group = entry?.group;
    if (!group || !Array.isArray(group.views)) continue;
    group.views = group.views.filter((id) => kept.has(id));
    if (group.activeView && !group.views.includes(group.activeView)) {
      const nextActive = group.views[0];
      if (nextActive) group.activeView = nextActive;
      else delete group.activeView;
    }
    for (const id of group.views) referenced.add(id);
  }
  for (const id of Object.keys(source.panels)) {
    if (!referenced.has(id)) delete source.panels[id];
  }
  if (!rootOk && referenced.size === 0 && !hasEdgeGroups) return null;
  return source as unknown as SerializedDockview;
}
