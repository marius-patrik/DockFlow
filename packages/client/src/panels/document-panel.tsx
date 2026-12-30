import { Code2, FileText } from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import {
  DOCUMENT_PANEL_ID,
  type DocumentSource,
  OPEN_DOCUMENT_EVENT,
  OPEN_PDF_EVENT,
  type OpenDocumentDetail,
  takePendingDocumentSource,
} from '@dockflow/plugin-document/functions/document';
import {
  DOCUMENT_APP_MODE_KEY,
  type DocumentAppMode,
  resolveDocumentAppMode,
} from '@dockflow/plugin-document/functions/document';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';
import { DocumentEmptyState } from '@dockflow/plugin-document/components/DocumentEmptyState';
import { UntitledCodeEditor } from './EditorPanel';
import { DocumentWorkspace } from './DocumentPanel-document-workspace';

/**
 * Generic Document app (id `document`, legacy aliases `pdf` and the
 * former Code panel `editor`). Two app modes — rich document and code
 * buffer — switched from the titlebar; the legacy `editor` tab restores
 * in code mode. Listens for `dockflow:open-document` and the legacy
 * browser handoff `dockflow:open-pdf`, consuming pending sources.
 */
export function DocumentPanel(props: { api?: { id: string } }) {
  const { t } = useTranslation();
  const panelId = props.api?.id ?? DOCUMENT_PANEL_ID;
  const [appMode, setAppMode] = useState<DocumentAppMode>(() => {
    let stored: string | null = null;
    try {
      stored = readScopedMirror(DOCUMENT_APP_MODE_KEY);
    } catch {
      // ignore
    }
    return resolveDocumentAppMode(panelId, stored);
  });
  const switchAppMode = (next: DocumentAppMode) => {
    // Code mode is an in-session choice only: never persist it, so
    // reopening Document always lands in the WYSIWYG editor.
    setAppMode(next);
    try {
      removeScopedMirror(DOCUMENT_APP_MODE_KEY);
    } catch {
      // ignore
    }
  };
  useToolbarContributions(panelId, {
    menus: {
      view: [
        {
          id: 'document.app-mode.rich',
          label: t('document.appModeRich', 'Document'),
          icon: FileText,
          checked: appMode === 'rich',
          separatorBefore: true,
          onSelect: () => switchAppMode('rich'),
        },
        {
          id: 'document.app-mode.code',
          label: t('document.appModeCode', 'Code'),
          icon: Code2,
          checked: appMode === 'code',
          onSelect: () => switchAppMode('code'),
        },
      ],
    },
    actions: [
      {
        id: 'document.app-mode.toggle',
        label:
          appMode === 'code'
            ? t('document.appModeRich', 'Document')
            : t('document.appModeCode', 'Code'),
        icon: appMode === 'code' ? FileText : Code2,
        onSelect: () => switchAppMode(appMode === 'code' ? 'rich' : 'code'),
      },
    ],
  });
  const [source, setSource] = useState<DocumentSource | null>(() => takePendingDocumentSource());
  const activePanelId = useAppStore((state) => state.activePanelId);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const activeRef = useRef(activePanelId);
  activeRef.current = activePanelId;

  useEffect(() => {
    const takeOver = (next: DocumentSource) => {
      // Only take over when active or empty; a per-file tab opened by
      // the layout listener must not be stolen by a background panel.
      if (
        sourceRef.current &&
        activeRef.current !== DOCUMENT_PANEL_ID &&
        activeRef.current !== 'pdf'
      ) {
        return;
      }
      takePendingDocumentSource();
      setSource(next);
      // An opened document always lands in rich mode.
      setAppMode('rich');
    };
    const onOpenDocument = (event: Event) => {
      const detail = (event as CustomEvent<OpenDocumentDetail>).detail;
      if (detail?.path) takeOver({ kind: 'path', path: detail.path });
      else if (detail?.url) takeOver({ kind: 'url', url: detail.url });
      else if (detail?.template) {
        takeOver({ kind: 'untitled', id: crypto.randomUUID(), template: detail.template });
      }
    };
    const onOpenPdf = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string; url?: string }>).detail;
      if (detail?.path) takeOver({ kind: 'path', path: detail.path });
      else if (detail?.url) takeOver({ kind: 'url', url: detail.url });
    };
    window.addEventListener(OPEN_DOCUMENT_EVENT, onOpenDocument);
    window.addEventListener(OPEN_PDF_EVENT, onOpenPdf);
    return () => {
      window.removeEventListener(OPEN_DOCUMENT_EVENT, onOpenDocument);
      window.removeEventListener(OPEN_PDF_EVENT, onOpenPdf);
    };
  }, []);

  if (appMode === 'code') {
    return (
      <Suspense
        fallback={
          <div className="flex h-full flex-col gap-3 p-4" role="status" aria-label="Loading code…">
            <div className="h-4 w-40 animate-pulse rounded-md bg-muted" />
            <div className="min-h-0 flex-1 animate-pulse rounded-md bg-muted" />
          </div>
        }
      >
        <UntitledCodeEditor panelId={panelId} />
      </Suspense>
    );
  }
  if (!source) return <DocumentEmptyState panelId={panelId} onOpenSource={setSource} />;
  return (
    <DocumentWorkspace
      key={
        source.kind === 'path'
          ? `path:${source.path}`
          : source.kind === 'url'
            ? `url:${source.url}`
            : source.kind === 'file'
              ? `file:${source.name}`
              : `untitled:${source.id}`
      }
      panelId={panelId}
      source={source}
      onOpenSource={setSource}
    />
  );
}
