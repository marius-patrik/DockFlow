import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { requestConfirm } from '@dockflow/lib/confirm/request-confirm';
import {
  ILLUSTRATOR_OPEN_EVENT,
  takeIllustratorOpenRequest,
} from '@dockflow/lib/illustrator-open-request';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useEffect } from 'react';
import { closeDecision } from '../functions/illustrator/close-decision';
import type { DocumentSession, SaveOptions } from '../functions/illustrator/lifecycle';
import { loadVectorPreferences } from '../functions/illustrator/load-vector-preferences';
import { normalizeDocument, type VectorDocument } from '../functions/illustrator/model';
import { planSave } from '../functions/illustrator/plan-save';
import { pushVectorHistory } from '../functions/illustrator/preferences';
import { proxyPaint } from '../functions/illustrator/proxy-paint';
import { resolveVectorBlackExport } from '../functions/illustrator/resolve-vector-black-export';
import { setProxyPaint } from '../functions/illustrator/set-proxy-paint';
import type { useIllustratorPointerUp } from './illustrator-pointer-up';
import { getVectorHost } from './vector-host/get-vector-host';
/** Save/open/export/import, recolor, undo/redo and type server operations.
 * Split from IllustratorPanel.tsx (ratchet god-file split); behaviour
 * is unchanged, stages chain via ReturnType. */
export function useIllustratorFileOps(prev: ReturnType<typeof useIllustratorPointerUp>) {
  const {
    client,
    doc,
    setDoc,
    setSelectedId,
    setSelectedIds,
    setStatus,
    savedId,
    setSavedId,
    sessionFlags,
    setSessionFlags,
    setLastSavedAt,
    undoRef,
    redoRef,
    vectorPrefs,
    listQuery,
    createMutation,
    updateMutation,
    commit,
    saveRef,
    selected,
    selection,
    applyAppearance,
    relayoutText,
  } = prev;
  const markSaved = (id: number | null) => {
    const now = Date.now();
    setLastSavedAt(now);
    writeScopedMirror('dockflow:illustrator:last-saved', String(now));
    removeScopedMirror('dockflow:illustrator:recovery');
    setSavedId(id);
    setSessionFlags((flags) => ({ ...flags, dirty: false, isCopy: false, readOnly: false }));
  };
  const downloadCopy = async (options: SaveOptions, filename: string) => {
    const saveBlob = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    };
    const fromBase64 = (base64: string, type: string) =>
      saveBlob(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type }));
    if (options.format === 'pdf') {
      const result = await client.illustrator.exportPdf.mutate({
        document: doc as never,
        blackExport: resolveVectorBlackExport(loadVectorPreferences()),
      });
      fromBase64(result.base64, 'application/pdf');
    } else if (options.format === 'eps') {
      const result = await client.illustrator.exportEps.mutate({
        document: doc as never,
        blackExport: resolveVectorBlackExport(loadVectorPreferences()),
      });
      saveBlob(new Blob([result.text], { type: 'application/postscript' }));
    } else if (options.format === 'dxf') {
      const result = await client.illustrator.exportDxf.mutate({ document: doc as never });
      saveBlob(new Blob([result.text], { type: 'application/dxf' }));
    } else if (options.format === 'svg') {
      const result = await client.illustrator.exportSvg.mutate({ document: doc as never });
      saveBlob(new Blob([result.svg], { type: 'image/svg+xml' }));
    } else if (options.format === 'svgz') {
      const result = await client.illustrator.exportSvgz.mutate({ document: doc as never });
      fromBase64(result.base64, 'image/svg+xml');
    } else {
      const result = await client.illustrator.exportAi.mutate({
        document: doc as never,
        template: options.format === 'ait',
        blackExport: resolveVectorBlackExport(loadVectorPreferences()),
      });
      fromBase64(result.base64, 'application/pdf');
    }
  };
  const saveWith = async (
    mode: 'save' | 'save-as' | 'save-copy',
    options?: SaveOptions,
    name?: string | undefined,
  ) => {
    const session: DocumentSession = {
      documentId: savedId,
      name: name ?? doc.name,
      format: options?.format ?? 'ai',
      readOnly: sessionFlags.readOnly,
      isCopy: sessionFlags.isCopy,
      dirty: sessionFlags.dirty,
    };
    const plan = planSave(doc, session, mode, options, name);
    if (plan.action === 'refused-read-only') {
      setStatus('Read-only document: use Save As');
      return;
    }
    try {
      if (plan.action === 'download') {
        await downloadCopy(plan.options, plan.filename);
        setStatus(`Saved a copy as ${plan.filename}`);
        return;
      }
      const named = { ...doc, name: name ?? doc.name };
      if (plan.action === 'update' && savedId) {
        await updateMutation.mutateAsync({
          id: savedId,
          name: named.name,
          document: named as never,
        });
        markSaved(savedId);
      } else {
        const row = await createMutation.mutateAsync({
          name: named.name,
          document: named as never,
        });
        markSaved(row.id);
      }
      if (name && name !== doc.name) setDoc(named);
      setStatus(`Saved ${plan.filename} to account`);
      fireAndForget('refetch illustrator documents', listQuery.refetch());
    } catch {
      setStatus('Saved locally (sign in for account save)');
    }
  };
  const save = async () => saveWith('save');
  saveRef.current = save;
  const openDocument = async (
    next: VectorDocument,
    opts: { id: number | null; readOnly?: boolean; isCopy?: boolean },
  ) => {
    const decision = closeDecision({
      documentId: savedId,
      name: doc.name,
      format: 'ai',
      readOnly: sessionFlags.readOnly,
      isCopy: sessionFlags.isCopy,
      dirty: sessionFlags.dirty,
    });
    if (
      decision !== 'close' &&
      !(await requestConfirm({
        title:
          decision === 'prompt-read-only'
            ? getVectorHost().translate('confirmDialog.discardReadOnlyTitle')
            : getVectorHost().translate('confirmDialog.openAnywayTitle'),
        ...(decision === 'prompt-read-only'
          ? {}
          : { description: getVectorHost().translate('confirmDialog.openAnywayBody') }),
        actionLabel: getVectorHost().translate('confirmDialog.openAnyway'),
        cancelLabel: getVectorHost().translate('confirmDialog.keepEditing'),
        destructive: true,
      }))
    )
      return;
    undoRef.current = [];
    redoRef.current = [];
    setDoc(normalizeDocument(next));
    setSavedId(opts.id);
    setSessionFlags({ readOnly: !!opts.readOnly, isCopy: !!opts.isCopy, dirty: false });
    setSelectedId(null);
    setSelectedIds([]);
    setStatus(
      opts.readOnly
        ? `Opened ${next.name} read-only`
        : opts.isCopy
          ? `Opened a copy of ${next.name}`
          : `Opened ${next.name}`,
    );
  };
  const exportSvgFile = async () => {
    try {
      const { svg } = await client.illustrator.exportSvg.mutate({ document: doc as never });
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${doc.name}.svg`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setStatus('SVG export needs sign-in');
    }
  };
  const importSvgFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.svg,image/svg+xml';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const { document } = await client.illustrator.importSvg.mutate({
          svg: await file.text(),
          name: file.name.replace(/\.svg$/i, ''),
        });
        commit(normalizeDocument(document));
        setSavedId(null);
        setStatus(`Imported ${file.name}`);
      } catch {
        setStatus('SVG import needs sign-in');
      }
    };
    input.click();
  };
  // Explorer routing (#1818): .ai/.ait/.svg/.svgz/.eps/.dxf/.dwg open
  // here by workspace path; consume the pending request on mount and
  // follow later requests while mounted.
  useEffect(() => {
    const openPath = async (path: string) => {
      try {
        const { document } = await client.illustrator.importWorkspaceFile.mutate({ path });
        commit(normalizeDocument(document));
        setSavedId(null);
        setStatus(`Opened ${path}`);
      } catch {
        setStatus(`Could not open ${path} (sign-in or unsupported artwork)`);
      }
    };
    const pending = takeIllustratorOpenRequest();
    if (pending) void openPath(pending);
    const onOpen = (event: Event) => {
      const path =
        takeIllustratorOpenRequest() ?? (event as CustomEvent<{ path?: string }>).detail?.path;
      if (path) void openPath(path);
    };
    window.addEventListener(ILLUSTRATOR_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(ILLUSTRATOR_OPEN_EVENT, onOpen);
  }, [client, commit, setSavedId, setStatus]);
  const recolor = async (mode: 'invert' | 'grayscale' | 'saturate' | 'desaturate') => {
    try {
      const result = await client.illustrator.recolor.mutate({ document: doc as never, mode });
      commit(normalizeDocument(result.document));
      setStatus(`Recoloured (${mode})`);
    } catch {
      setStatus('Recolour needs sign-in (server)');
    }
  };
  const swatchMaintenance = async (kind: 'add-used' | 'delete-unused') => {
    try {
      const result =
        kind === 'add-used'
          ? await client.illustrator.addUsedColorsToSwatches.mutate({ document: doc as never })
          : await client.illustrator.deleteUnusedSwatches.mutate({ document: doc as never });
      commit(normalizeDocument(result.document));
      setStatus(kind === 'add-used' ? 'Used colours added to swatches' : 'Unused swatches deleted');
    } catch {
      setStatus('Swatch maintenance needs sign-in (server)');
    }
  };
  const swapFillStroke = () => {
    if (!selected) return;
    const fill = proxyPaint(selected.appearance, 'fill');
    const stroke = proxyPaint(selected.appearance, 'stroke');
    applyAppearance(
      setProxyPaint(setProxyPaint(selected.appearance, 'fill', stroke), 'stroke', fill),
    );
  };
  const undo = () => {
    const prev = undoRef.current.pop();
    if (prev) {
      pushVectorHistory(redoRef.current, { label: prev.label, document: doc }, vectorPrefs);
      setDoc(prev.document);
      setStatus(`Undo: ${prev.label}`);
    } else setStatus('Nothing to undo');
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (next) {
      pushVectorHistory(undoRef.current, { label: next.label, document: doc }, vectorPrefs);
      setDoc(next.document);
      setStatus(`Redo: ${next.label}`);
    } else setStatus('Nothing to redo');
  };

  const typeServerOp = async (
    op:
      | 'create-outlines'
      | 'find-replace'
      | 'smart-punctuation'
      | 'upper'
      | 'lower'
      | 'title'
      | 'sentence',
  ) => {
    try {
      if (op === 'create-outlines') {
        const result = await client.illustrator.createOutlines.mutate({
          document: doc as never,
          nodeIds: selection.filter((n) => n.kind === 'text').map((n) => n.id),
        });
        commit(normalizeDocument(result.document));
        setStatus('Created outlines');
        return;
      }
      const find =
        op === 'find-replace' ? await promptText({ title: 'Find', inputMode: 'search' }) : null;
      if (op === 'find-replace' && !find) return;
      const replace =
        op === 'find-replace'
          ? ((await promptText({ title: 'Replace with', initialValue: '' })) ?? '')
          : undefined;
      const result = await client.illustrator.textOp.mutate({
        document: doc as never,
        op,
        find: find ?? undefined,
        replace,
      });
      const nextDoc = normalizeDocument(result.document);
      commit(nextDoc);
      setStatus(op === 'find-replace' ? `Replaced ${result.count}` : 'Type updated');
      for (const n of nextDoc.nodes) if (n.kind === 'text') await relayoutText(nextDoc, n.id);
    } catch {
      setStatus('Type operation needs sign-in (server)');
    }
  };
  return {
    ...prev,
    markSaved,
    downloadCopy,
    saveWith,
    save,
    openDocument,
    exportSvgFile,
    importSvgFile,
    recolor,
    swatchMaintenance,
    swapFillStroke,
    undo,
    redo,
    typeServerOp,
  };
}
