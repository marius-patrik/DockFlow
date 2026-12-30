/**
 * Document commands/keybindings, extracted from DocumentPanel
 * (god-file ratchet split, TODO row 28); behaviour unchanged.
 */

import { useCallback, useEffect } from 'react';
import type { DocumentSidebarTab } from '@/components/document/DocumentSidebar';
import type { SourceApi } from '@/components/document/SourceEditor';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import {
  type DocumentMode,
  registerDocumentCommandHandler,
  runDocumentCommand,
} from '@/lib/document';
import { focusOmnibar } from '@/lib/focus-omnibar';
import { useKeyCommand } from '@/lib/use-key-command';

interface UseDocumentCommandsOptions {
  panelId: string;
  stateRef: import('react').RefObject<{ mode: DocumentMode }>;
  sourceRef: import('react').RefObject<SourceApi | null>;
  saveRef: import('react').RefObject<(announce?: boolean) => Promise<void>>;
  exportAs: (format: 'pdf') => Promise<void>;
  switchMode: (mode: DocumentMode) => Promise<void> | void;
  setFindSignal: import('react').Dispatch<import('react').SetStateAction<number>>;
  setSidebarTab: import('react').Dispatch<import('react').SetStateAction<DocumentSidebarTab>>;
  setSidebarOpen: import('react').Dispatch<import('react').SetStateAction<boolean>>;
}

export function useDocumentCommands({
  panelId,
  stateRef,
  sourceRef,
  saveRef,
  exportAs,
  switchMode,
  setFindSignal,
  setSidebarTab,
  setSidebarOpen,
}: UseDocumentCommandsOptions) {
  const handleCommand = useCallback(
    (action: string) => {
      switch (action) {
        case 'find':
          if (stateRef.current.mode === 'wysiwyg') setFindSignal((n) => n + 1);
          else if (!focusOmnibar()) sourceRef.current?.focus();
          break;
        case 'save':
          fireAndForget('save document', saveRef.current(true));
          break;
        case 'export-pdf':
          fireAndForget('export document', exportAs('pdf'));
          break;
        case 'cycle-mode': {
          const order: DocumentMode[] = ['wysiwyg', 'typst', 'latex', 'markdown', 'pdf'];
          const index = order.indexOf(stateRef.current.mode);
          fireAndForget(
            'switch document mode',
            switchMode(order[(index + 1) % order.length] ?? stateRef.current.mode),
          );
          break;
        }
        case 'toggle-outline':
          setSidebarTab('outline');
          setSidebarOpen((open) => !open);
          break;
        case 'toggle-comments':
          setSidebarTab('comments');
          setSidebarOpen(true);
          break;
      }
    },
    [
      exportAs,
      switchMode,
      sourceRef.current?.focus,
      setFindSignal,
      stateRef.current.mode,
      setSidebarTab,
      setSidebarOpen,
      saveRef.current,
    ],
  );

  useEffect(() => registerDocumentCommandHandler(panelId, handleCommand), [panelId, handleCommand]);
  useKeyCommand({
    id: 'document.cycle-mode',
    label: 'Cycle document mode',
    category: 'Document',
    defaultBinding: 'mod+alt+m',
    handler: () => runDocumentCommand('cycle-mode'),
  });
  useKeyCommand({
    id: 'document.export-pdf',
    label: 'Export document as PDF',
    category: 'Document',
    defaultBinding: 'mod+shift+e',
    handler: () => runDocumentCommand('export-pdf'),
  });
  useKeyCommand({
    id: 'document.outline',
    label: 'Toggle document outline',
    category: 'Document',
    defaultBinding: 'mod+shift+o',
    handler: () => runDocumentCommand('toggle-outline'),
  });
  // Cmd+F is registered by PdfViewer (pdf.search) with a fallback to
  // runDocumentCommand('find'); Cmd+S goes through file.save below.
  return { handleCommand };
}
