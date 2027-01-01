import { DocumentEmptyState } from '@dockflow/plugin-document/components/DocumentEmptyState';
import {
  DOCUMENT_PANEL_ID,
  type DocumentSource,
  OPEN_DOCUMENT_EVENT,
  OPEN_PDF_EVENT,
  type OpenDocumentDetail,
  takePendingDocumentSource,
} from '@dockflow/plugin-document/functions/document';
import { Code2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { openPanel } from '@/lib/layout';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';
import { DocumentWorkspace } from './DocumentPanel-document-workspace';

/**
 * Generic Document app (id `document`, legacy alias `pdf`). Code is a
 * separate app panel (`code`); the View menu's Code entry opens it.
 * Listens for `dockflow:open-document` and the legacy browser handoff
 * `dockflow:open-pdf`, consuming pending sources.
 */
export function DocumentPanel(props: { api?: { id: string } }) {
  const { t } = useTranslation();
  const panelId = props.api?.id ?? DOCUMENT_PANEL_ID;
  const openCodePanel = () => openPanel('code');
  useToolbarContributions(panelId, {
    menus: {
      view: [
        {
          id: 'document.app-mode.code',
          label: t('document.appModeCode', 'Code'),
          icon: Code2,
          separatorBefore: true,
          onSelect: openCodePanel,
        },
      ],
    },
    actions: [
      {
        id: 'document.app-mode.toggle',
        label: t('document.appModeCode', 'Code'),
        icon: Code2,
        onSelect: openCodePanel,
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
