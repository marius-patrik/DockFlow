import { currentAccountEpoch, isCurrentAccount } from '@dockflow/lib/account-epoch';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useSession } from '@/lib/auth-client';
import { loadLayout, setLayoutSyncHandler } from '@/lib/layout';
import { reportSyncFailure } from '@/lib/report-sync-failure';
import { reportSyncStart } from '@/lib/report-sync-start';
import { reportSyncSuccess } from '@/lib/report-sync-success';
import { advanceSaveBase } from '@/lib/save-queue/advance-save-base';
import { advanceSaveVersion } from '@/lib/save-queue/advance-save-version';
import { canonicalJson } from '@/lib/save-queue/canonical-json';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import { isStrictlyNewerTimestamp } from '@/lib/save-queue/is-strictly-newer-timestamp';
import { sessionUserId } from '@/lib/session-user-id';
import { saveLayoutWithConflictChoice } from '@/lib/sync-conflict/save-layout-with-conflict-choice';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { type LayoutBlob, useAppStore } from '@/store/app-store';

/**
 * Layout persistence: localStorage gives instant restore; when signed in the
 * layout also syncs to Postgres tied to the account — loaded on sign-in when
 * the server copy is newer, saved (debounced) on every layout change.
 */
export function useLayoutSync() {
  const trpc = useTRPC();
  const client = useTRPCClient();
  const { data: session } = useSession();
  const userId = sessionUserId(session);
  const appliedFor = useRef<string | null>(null);
  // Layout writes sequence through one revisioned queue; the debounce
  // only decides when to enqueue (.agents/requirements/async-ownership.md).
  const layoutQueueRef = useRef(createRevisionedSaveQueue());
  const layoutBaseRef = useRef<string | undefined>(undefined);
  // Last known server record version (§10), sent as `baseVersion`
  // alongside the timestamp base; unknown until a get/save returns it.
  const layoutVersionRef = useRef<number | undefined>(undefined);
  // Canonical JSON of the blob the server is already known to hold for
  // this account. Re-saving it (echo of applying the server layout,
  // beforeunload flush, refetch loop) only bumps `updatedAt`, which
  // stales every other tab/device's base so its next save 409s and
  // force-retries — tabs then fight forever. Identical = no POST.
  const lastSavedLayoutJsonRef = useRef<string | null>(null);
  const enqueueLayoutSave = useCallback(
    (blob: LayoutBlob) => {
      const blobJson = canonicalJson(blob);
      if (blobJson === lastSavedLayoutJsonRef.current) return;
      const epoch = currentAccountEpoch();
      const queue = layoutQueueRef.current;
      queue.enqueue(async () => {
        if (!isCurrentAccount(epoch)) return;
        if (blobJson === lastSavedLayoutJsonRef.current) return;
        reportSyncStart();
        // A 409 means the stored layout moved past our base (another
        // tab/device): surface a diff/choice instead of silently
        // overwriting the server copy (§12). The local layout stays
        // in effect until the user chooses in the sync-status dialog.
        const result = await saveLayoutWithConflictChoice(
          (baseUpdatedAt, baseVersion) =>
            client.layouts.save.mutate({ data: { ...blob }, baseUpdatedAt, baseVersion }),
          async () => {
            const current = await client.layouts.get.query();
            return {
              data: (current.data as Record<string, unknown> | null) ?? null,
              updatedAt: current.updatedAt ?? null,
              version: current.version ?? null,
            };
          },
          { ...blob } as Record<string, unknown>,
          layoutBaseRef.current,
          layoutVersionRef.current,
        );
        reportSyncSuccess();
        layoutBaseRef.current = advanceSaveBase(layoutBaseRef.current, result.updatedAt);
        layoutVersionRef.current = advanceSaveVersion(layoutVersionRef.current, result.version);
        if (isCurrentAccount(epoch)) {
          lastSavedLayoutJsonRef.current = blobJson;
          useAppStore.setState({ layoutUpdatedAt: result.updatedAt });
        }
      });
      void queue.flush().catch((error: unknown) => {
        // Offline / conflict / signed out mid-save: local copy stands,
        // sync-status element shows which.
        reportSyncFailure(error);
      });
    },
    [client],
  );

  const serverLayout = useQuery({
    ...trpc.layouts.get.queryOptions(),
    enabled: Boolean(userId),
  });

  // Account switch: base/dedupe/applied markers belong to the previous
  // account's row and must never gate or suppress this account's saves.
  const layoutSyncUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (layoutSyncUserRef.current === userId) return;
    layoutSyncUserRef.current = userId;
    appliedFor.current = null;
    layoutBaseRef.current = undefined;
    layoutVersionRef.current = undefined;
    lastSavedLayoutJsonRef.current = null;
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setLayoutSyncHandler(null);
      appliedFor.current = null;
      return;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    setLayoutSyncHandler((blob: LayoutBlob) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => enqueueLayoutSave(blob), 800);
    });
    return () => {
      if (timer) clearTimeout(timer);
      setLayoutSyncHandler(null);
    };
  }, [userId, enqueueLayoutSave]);

  useEffect(() => {
    if (!userId || serverLayout.isPending) return;
    if (!serverLayout.data?.data || !serverLayout.data.updatedAt) {
      const local = useAppStore.getState().layoutBlob;
      if (local && appliedFor.current !== `${userId}:empty`) {
        appliedFor.current = `${userId}:empty`;
        enqueueLayoutSave(local);
      }
      return;
    }
    const key = `${userId}:${serverLayout.data.updatedAt}`;
    if (appliedFor.current === key) return;
    appliedFor.current = key;
    layoutBaseRef.current = advanceSaveBase(layoutBaseRef.current, serverLayout.data.updatedAt);
    layoutVersionRef.current = advanceSaveVersion(
      layoutVersionRef.current,
      serverLayout.data.version,
    );
    const localUpdatedAt = useAppStore.getState().layoutUpdatedAt;
    const serverNewer =
      !localUpdatedAt ||
      new Date(serverLayout.data.updatedAt).getTime() > new Date(localUpdatedAt).getTime();
    // Identical blob: the live Dockview already shows exactly this
    // layout (second context restored from the same storage, or the
    // echo of our own save). Re-applying it remounts every panel —
    // dozens of queries re-batch at once and every panel effect
    // re-runs — for no visible change. Adopt the server base only.
    if (
      canonicalJson(useAppStore.getState().layoutBlob) === canonicalJson(serverLayout.data.data)
    ) {
      lastSavedLayoutJsonRef.current = canonicalJson(serverLayout.data.data);
      if (localUpdatedAt !== serverLayout.data.updatedAt) {
        useAppStore.setState({ layoutUpdatedAt: serverLayout.data.updatedAt });
      }
    } else if (serverNewer && loadLayout(serverLayout.data.data)) {
      // Applying the server layout echoes back as a layout change;
      // remember the server already holds this blob so the echo does
      // not re-save it (and stale every other client's base).
      lastSavedLayoutJsonRef.current = canonicalJson(serverLayout.data.data);
      useAppStore
        .getState()
        .setLayoutBlob(serverLayout.data.data as LayoutBlob, serverLayout.data.updatedAt);
    } else if (isStrictlyNewerTimestamp(localUpdatedAt, serverLayout.data.updatedAt)) {
      // Local copy is strictly newer: push it up so the account
      // catches up. Equal timestamps = already synced; pushing then
      // re-saves on every refetch, each save bumping `updatedAt` so
      // the next refetch pushes again (409-spam loop across tabs).
      const local = useAppStore.getState().layoutBlob;
      if (local) enqueueLayoutSave(local);
    }
  }, [userId, serverLayout.data, serverLayout.isPending, enqueueLayoutSave]);
}
