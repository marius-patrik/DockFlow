import { DOCUMENT_APP_MODE_KEY } from '@dockflow/plugin-document/functions/document';
import type { DockviewReadyEvent } from 'dockview-react';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { rafCoalesce } from '@/lib/drag/raf-coalesce';
import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-registry';
import { loadLocalSettings } from '@/lib/settings';
import { useAppStore } from '@/store/app-store';
import { registerEditorOpener } from '@/store/register-editor-opener';
import { globalSlot } from './core';
import { panelArea, sidebarArea } from './edge-areas';
import { loadLayout } from './load-layout';
import { openDocumentFile } from './open-document-file';
import { openFileInEditor } from './open-file-in-editor';
import { openPanel } from './open-panel';
import { saveLayout } from './save-layout';
import { schedulePersist } from './schedule-persist';
import { setApi } from './set-api';
import { setApplying } from './set-applying';
import { disposables, setDisposables } from './set-disposables';
import { setLastOpenTarget } from './set-last-open-target';
import { syncStore } from './sync-store';
import { trackSashDrag } from './track-sash-drag';

/** Wire a ready Dockview instance: restore layout, mirror state, persist changes. */
export function initLayout(event: DockviewReadyEvent) {
  for (const disposable of disposables) disposable.dispose();
  setDisposables([]);
  setLastOpenTarget(null);
  panelArea.wasOpen = false;
  sidebarArea.wasOpen = false;
  const dockApi = event.api;
  setApi(dockApi);
  globalSlot.__dockflowApi = dockApi;

  registerEditorOpener((path, options) => openFileInEditor(path, options));

  // Edge area locations come from settings (live changes via App effect).
  panelArea.setStore({ location: panelArea.settingLocation() });
  sidebarArea.setStore({ location: sidebarArea.settingLocation() });

  // Restore the remembered layout; with none/corrupt, start empty.
  const stored = useAppStore.getState().layoutBlob;
  if (!loadLayout(stored)) {
    setApplying(true);
    try {
      dockApi.clear();
    } finally {
      setApplying(false);
    }
  }
  syncStore();

  // Start panel: only when nothing was remembered (empty default wins
  // unless a start panel is explicitly set in settings).
  if (dockApi.panels.length === 0) {
    const startPanel = loadLocalSettings().values['general.startPanel'];
    if (startPanel === 'editor') {
      // Legacy Code start panel: Document app in code mode.
      try {
        writeScopedMirror(DOCUMENT_APP_MODE_KEY, 'code');
      } catch {
        // ignore
      }
      openPanel('document');
    } else if (
      typeof startPanel === 'string' &&
      startPanel !== 'none' &&
      (PANEL_IDS as readonly string[]).includes(startPanel)
    ) {
      openPanel(startPanel as PanelId);
    }
  }

  // Syncing the store per Dockview event re-renders the shell
  // against the pointer, so coalesce to one sync per frame. Note
  // Dockview does NOT fire layout-change for sash drags: grid
  // splitviews fire only at sash end, and the shell splitviews
  // holding the edge groups (secondary panel/sidebar) fire never —
  // the sash tracking below mirrors geometry live instead.
  const coalescedSync = rafCoalesce<null>(() => {
    syncStore();
    schedulePersist();
  });
  const onChange = () => coalescedSync.schedule(null);
  // Live geometry mirror during a sash drag, without persisting per
  // frame: overlays sized from the store (empty edge-area hint,
  // empty-workspace card) move/resize with the panel while it is
  // being adjusted, not stay at the pre-drag size (issue #1857).
  const coalescedGeometrySync = rafCoalesce<null>(() => {
    syncStore();
  });
  // Stamp the shared drag state for Dockview's own drags (tab,
  // floating header, sash) so CSS can drop transitions/blur.
  const onDragPointerDown = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (
      !target?.closest(
        '.dv-tab, .dv-sash, .dv-floating-overlay-host .dv-tabs-and-actions-container',
      )
    )
      return;
    document.documentElement.dataset.dragging = 'true';
    const endDrag = () => delete document.documentElement.dataset.dragging;
    if (target.closest('.dv-sash')) {
      trackSashDrag(
        window,
        () => coalescedGeometrySync.schedule(null),
        () => {
          endDrag();
          // Final exact size (Dockview's own pointerup handler on
          // document has already run by the time this bubbles to
          // window), then persist the adjusted size.
          syncStore();
          schedulePersist();
        },
      );
    } else {
      window.addEventListener('pointerup', endDrag, { once: true });
      window.addEventListener('pointercancel', endDrag, { once: true });
    }
  };
  window.addEventListener('pointerdown', onDragPointerDown, true);
  disposables.push({
    dispose: () => window.removeEventListener('pointerdown', onDragPointerDown, true),
  });
  disposables.push(
    dockApi.onDidActivePanelChange(onChange),
    dockApi.onDidAddPanel(onChange),
    dockApi.onDidRemovePanel(onChange),
    dockApi.onDidLayoutChange(onChange),
  );

  const onOpenDocument = (event: Event) => {
    const detail = (event as CustomEvent<{ path?: string; url?: string }>).detail;
    if (detail?.path) openDocumentFile(detail.path);
    else openPanel('document');
  };
  window.addEventListener('dockflow:open-document', onOpenDocument);
  window.addEventListener('dockflow:open-pdf', onOpenDocument);
  disposables.push({
    dispose: () => {
      window.removeEventListener('dockflow:open-document', onOpenDocument);
      window.removeEventListener('dockflow:open-pdf', onOpenDocument);
    },
  });

  // Flush the local copy synchronously before the tab goes away.
  const flush = () => saveLayout();
  window.addEventListener('beforeunload', flush);
  disposables.push({
    dispose: () => window.removeEventListener('beforeunload', flush),
  });
}
