import type { SerializedDockview } from 'dockview-react';
import { parseWindowsMeta } from '@/lib/window-manager/parse-windows-meta';
import type { LayoutBlob } from '@/store/app-store';
import { reconcileArea } from './blob-reconcile-area';
import { panelArea, sidebarArea } from './edge-areas';
import { isValidBlob } from './is-valid-blob';
import { pruneSerializedLayout } from './prune-serialized-layout';
import { retitlePanels } from './retitle-panels';
import { api } from './set-api';
import { setApplying } from './set-applying';
import { preservingWindowsMeta } from './set-preserving-windows-meta';
import { setWindowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

function reconcileSecondary(blob: LayoutBlob) {
  // Panel first, then sidebar: if the blob/settings put both on the
  // same side, ensureAreaGroup's conflict rule flips the panel.
  reconcileArea(
    panelArea,
    blob.secondary && typeof blob.secondary === 'object' ? blob.secondary : undefined,
  );
  reconcileArea(
    sidebarArea,
    blob.secondarySidebar && typeof blob.secondarySidebar === 'object'
      ? blob.secondarySidebar
      : undefined,
  );
}

/**
 * Pre-fix blobs stored floating positions relative to the main area
 * (Dockview's overlay host was synced to the grid rect); the host is now
 * viewport-fixed (index.css), so positions are viewport coords. Offset
 * legacy positions by the main card's current rect so windows restore
 * where they were. Right/bottom anchors convert against the viewport.
 */
function migrateFloatingCoords(layout: SerializedDockview) {
  const card = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  if (!card) return;
  const groups = (
    layout as unknown as {
      floatingGroups?: Array<{ position?: Record<string, unknown> | undefined }>;
    }
  ).floatingGroups;
  for (const group of groups ?? []) {
    const position = group.position;
    if (!position) continue;
    if (typeof position.left === 'number') position.left += card.left;
    if (typeof position.top === 'number') position.top += card.top;
    if (typeof position.right === 'number') {
      position.right += window.innerWidth - card.right;
    }
    if (typeof position.bottom === 'number') {
      position.bottom += window.innerHeight - card.bottom;
    }
  }
}

/** Apply a layout blob; empty/corrupt blobs recover to an empty workspace. */
export function loadLayout(blob: unknown): boolean {
  if (!api || !isValidBlob(blob)) return false;
  if (!preservingWindowsMeta) setWindowsMeta(parseWindowsMeta(blob.windows));
  const pruned = pruneSerializedLayout(blob.layout);
  if (pruned && blob.floatingCoords !== 'viewport') migrateFloatingCoords(pruned);
  setApplying(true);
  try {
    if (!pruned) {
      // Nothing recognisable left (fresh/corrupt/removed panels only):
      // recover to the empty workspace instead of crashing.
      api.clear();
    } else {
      api.fromJSON(pruned);
    }
    reconcileSecondary(blob);
    retitlePanels();
    syncStore();
    return true;
  } catch {
    try {
      api.clear();
      syncStore();
    } catch {
      // Dockview itself is broken; leave whatever is on screen.
    }
    return false;
  } finally {
    setApplying(false);
  }
}
