/** Extracted from ../PdfPanel.tsx (ratchet split): PDF search, forms and toolbar actions hook (part 2). Behavior preserved verbatim. */

import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@dockflow/lib/clipboard';
import { isUnauthorized, PanelError, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useKeyCommand } from '@dockflow/lib/keybindings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { ZOOM_STEPS } from '@dockflow/lib/zoom-steps';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ContrastIcon,
  CopyIcon,
  DownloadIcon,
  ExpandIcon,
  FileTextIcon,
  FolderOpenIcon,
  MessageSquareIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PenToolIcon,
  RotateCwIcon,
  SearchIcon,
} from 'lucide-animated';
import { Printer, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { ZOOM_STEPS } from '@/components/browser/zoom-steps';
import { isUnauthorized } from '@/components/is-unauthorized';
import { PanelError } from '@/components/panel-error';
import type { PageSearchHighlight } from '@/components/pdf/PdfPage';
import { toolbarAnimatedIcon } from '@/components/pdf/toolbar-animated-icon';
import { SignInRequired } from '@/components/sign-in-required';
import { toast } from '@/components/ui/toast';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { bytesToBase64 } from '@/lib/bytes-to-base64';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { writeClipboardText } from '@/lib/clipboard';
import { runDocumentCommand } from '@/lib/document';
import {
  OPEN_PDF_EVENT,
  PDF_HIGHLIGHT_COLORS,
  type PdfAnnotation,
  type PdfCommandAction,
} from '@/lib/pdf';
import { registerPdfCommandHandler } from '@/lib/register-pdf-command-handler';
import { runPdfCommand } from '@/lib/run-pdf-command';
import { useKeyCommand } from '@/lib/use-key-command';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import type { usePdfViewerCore } from './use-pdf-viewer-core';

export function usePdfViewer(core: ReturnType<typeof usePdfViewerCore>) {
  const {
    t,
    session,
    pdfClient,
    doc,
    numPages,
    loadError,
    annotations,
    currentPage,
    zoomMode,
    setZoomMode,
    customScale,
    setRotation,
    setInvertOverride,
    sidebarOpen,
    setSidebarOpen,
    setSidebarTab,
    searchMatches,
    activeMatch,
    highlightColor,
    setHighlightColor,
    notePlacement,
    setNotePlacement,
    setIsFullscreen,
    rootRef,
    fileInputRef,
    invert,
    title,
    scale,
    setZoom,
    jumpToPage,
    highlightSelection,
    openSearch,
    download,
    print,
    presentation,
    panelId,
    onOpenSource,
  } = core;
  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [setIsFullscreen, rootRef.current]);

  const uploadFile = useCallback(
    async (file: File) => {
      const data = await file.arrayBuffer();
      const bytes = new Uint8Array(data);
      // Prefer storing into workspace uploads/ so the doc gets a stable
      // path (annotations keyed by path); object-URL-style in-memory
      // fallback when the router is not wired / upload fails.
      try {
        const result = await pdfClient.upload({
          name: file.name,
          dataBase64: bytesToBase64(bytes),
        });
        toast.add({ title: t('pdf.uploaded', 'Uploaded'), description: result.path });
        if (onOpenSource) onOpenSource({ kind: 'path', path: result.path });
        else
          window.dispatchEvent(new CustomEvent(OPEN_PDF_EVENT, { detail: { path: result.path } }));
      } catch {
        if (onOpenSource) onOpenSource({ kind: 'file', name: file.name, data });
        else toast.add({ title: t('pdf.uploadFailed', 'Upload failed') });
      }
    },
    [onOpenSource, pdfClient, t],
  );

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      writeScopedMirror('dockflow-pdf-sidebar', open ? 'closed' : 'open');
      return !open;
    });
  }, [setSidebarOpen]);

  // ---- keybindings --------------------------------------------------------
  const handleCommand = useCallback(
    (action: PdfCommandAction) => {
      switch (action) {
        case 'search':
          openSearch();
          break;
        case 'zoom-in':
          setZoom(scale * 1.2);
          break;
        case 'zoom-out':
          setZoom(scale / 1.2);
          break;
        case 'zoom-reset':
          setZoomMode('fit-width');
          break;
        case 'rotate':
          setRotation((value) => (value + 90) % 360);
          break;
        case 'highlight':
          highlightSelection();
          break;
        case 'note':
          setNotePlacement(true);
          toast.add({ title: t('pdf.clickToPlaceNote', 'Click on the page to place a note') });
          break;
        case 'next-page':
          jumpToPage(currentPage + 1);
          break;
        case 'prev-page':
          jumpToPage(currentPage - 1);
          break;
        case 'presentation':
          fireAndForget('toggle pdf presentation', presentation());
          break;
      }
    },
    [
      currentPage,
      highlightSelection,
      jumpToPage,
      openSearch,
      presentation,
      scale,
      setZoom,
      t,
      setRotation,
      setZoomMode,
      setNotePlacement,
    ],
  );

  useEffect(() => registerPdfCommandHandler(panelId, handleCommand), [panelId, handleCommand]);

  useKeyCommand({
    id: 'pdf.search',
    label: 'Search in PDF',
    category: 'PDF',
    defaultBinding: 'mod+f',
    handler: () => {
      if (!runPdfCommand('search')) getDocumentHost().runDocumentCommand('find');
    },
  });
  useKeyCommand({
    id: 'pdf.zoom-in',
    label: 'PDF zoom in',
    category: 'PDF',
    defaultBinding: 'mod+=',
    handler: () => runPdfCommand('zoom-in'),
  });
  useKeyCommand({
    id: 'pdf.zoom-out',
    label: 'PDF zoom out',
    category: 'PDF',
    defaultBinding: 'mod+-',
    handler: () => runPdfCommand('zoom-out'),
  });
  useKeyCommand({
    id: 'pdf.zoom-fit',
    label: 'PDF fit width',
    category: 'PDF',
    defaultBinding: 'mod+0',
    handler: () => runPdfCommand('zoom-reset'),
  });
  useKeyCommand({
    id: 'pdf.rotate',
    label: 'Rotate PDF page',
    category: 'PDF',
    defaultBinding: 'mod+shift+r',
    handler: () => runPdfCommand('rotate'),
  });
  useKeyCommand({
    id: 'pdf.highlight',
    label: 'Highlight PDF selection',
    category: 'PDF',
    defaultBinding: 'mod+shift+h',
    handler: () => runPdfCommand('highlight'),
  });
  useKeyCommand({
    id: 'pdf.note',
    label: 'Add PDF note',
    category: 'PDF',
    defaultBinding: 'mod+shift+n',
    handler: () => runPdfCommand('note'),
  });
  useKeyCommand({
    id: 'pdf.presentation',
    label: 'PDF presentation mode',
    category: 'PDF',
    defaultBinding: 'mod+shift+p',
    handler: () => runPdfCommand('presentation'),
  });

  // ---- toolbar contributions ----------------------------------------------
  const zoomLabel = `${Math.round(scale * 100)}%`;
  useToolbarContributions(panelId, {
    menus: {
      file: [
        ...(onOpenSource
          ? [
              {
                id: 'pdf.open',
                label: t('pdf.open', 'Open PDF…'),
                icon: toolbarAnimatedIcon(FolderOpenIcon),
                onSelect: () => fileInputRef.current?.click(),
              },
            ]
          : []),
        {
          id: 'pdf.download',
          label: t('pdf.download', 'Download PDF'),
          icon: toolbarAnimatedIcon(DownloadIcon),
          disabled: !doc,
          separatorBefore: Boolean(onOpenSource),
          onSelect: download,
        },
        {
          id: 'pdf.print',
          label: t('pdf.print', 'Print PDF'),
          icon: Printer,
          disabled: !doc,
          shortcut: '⌘P',
          onSelect: print,
        },
      ],
      edit: [
        {
          id: 'pdf.highlight',
          label: t('pdf.highlightSelection', 'Highlight selection'),
          icon: toolbarAnimatedIcon(PenToolIcon),
          shortcut: '⇧⌘H',
          disabled: !doc,
          onSelect: highlightSelection,
        },
        {
          id: 'pdf.note',
          label: t('pdf.addNote', 'Add sticky note'),
          icon: toolbarAnimatedIcon(MessageSquareIcon),
          shortcut: '⇧⌘N',
          disabled: !doc,
          onSelect: () => handleCommand('note'),
        },
        {
          id: 'pdf.copy-selection',
          label: t('pdf.copySelection', 'Copy selection'),
          icon: toolbarAnimatedIcon(CopyIcon),
          disabled: !doc,
          onSelect: () => {
            const text = window.getSelection()?.toString();
            if (text) void writeClipboardText(text, { source: 'PDF selection' });
          },
        },
      ],
      view: [
        {
          id: 'pdf.zoom-in',
          label: t('pdf.zoomIn', 'Zoom in'),
          icon: ZoomIn,
          shortcut: '⌘=',
          disabled: !doc,
          onSelect: () => handleCommand('zoom-in'),
        },
        {
          id: 'pdf.zoom-out',
          label: t('pdf.zoomOut', 'Zoom out'),
          icon: ZoomOut,
          shortcut: '⌘-',
          disabled: !doc,
          onSelect: () => handleCommand('zoom-out'),
        },
        {
          id: 'pdf.fit-width',
          label: t('pdf.fitWidth', 'Fit width'),
          icon: toolbarAnimatedIcon(ExpandIcon),
          checked: zoomMode === 'fit-width',
          disabled: !doc,
          onSelect: () => setZoomMode('fit-width'),
        },
        {
          id: 'pdf.fit-page',
          label: t('pdf.fitPage', 'Fit page'),
          icon: toolbarAnimatedIcon(FileTextIcon),
          checked: zoomMode === 'fit-page',
          disabled: !doc,
          onSelect: () => setZoomMode('fit-page'),
        },
        {
          id: 'pdf.rotate',
          label: t('pdf.rotate', 'Rotate'),
          icon: toolbarAnimatedIcon(RotateCwIcon),
          shortcut: '⇧⌘R',
          disabled: !doc,
          separatorBefore: true,
          onSelect: () => handleCommand('rotate'),
        },
        {
          id: 'pdf.sidebar',
          label: sidebarOpen
            ? t('pdf.hideSidebar', 'Hide PDF sidebar')
            : t('pdf.showSidebar', 'Show PDF sidebar'),
          icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
          checked: sidebarOpen,
          onSelect: toggleSidebar,
        },
        {
          id: 'pdf.invert',
          label: t('pdf.invert', 'Invert page colours (dark mode)'),
          icon: toolbarAnimatedIcon(ContrastIcon),
          checked: invert,
          disabled: !doc,
          onSelect: () => setInvertOverride(!invert),
        },
        {
          id: 'pdf.presentation',
          label: t('pdf.presentation', 'Presentation mode'),
          icon: toolbarAnimatedIcon(ExpandIcon),
          shortcut: '⇧⌘P',
          disabled: !doc,
          onSelect: () => void presentation(),
        },
      ],
      panel: {
        label: 'PDF',
        items: [
          {
            id: 'pdf.search',
            label: t('pdf.search', 'Search in document'),
            icon: toolbarAnimatedIcon(SearchIcon),
            shortcut: '⌘F',
            disabled: !doc,
            onSelect: openSearch,
          },
          {
            id: 'pdf.prev-page',
            label: t('pdf.prevPage', 'Previous page'),
            icon: toolbarAnimatedIcon(ChevronLeftIcon),
            disabled: !doc || currentPage <= 1,
            onSelect: () => jumpToPage(currentPage - 1),
          },
          {
            id: 'pdf.next-page',
            label: t('pdf.nextPage', 'Next page'),
            icon: toolbarAnimatedIcon(ChevronRightIcon),
            disabled: !doc || currentPage >= numPages,
            onSelect: () => jumpToPage(currentPage + 1),
          },
          {
            id: 'pdf.annotations',
            label: t('pdf.annotations', 'Annotations'),
            icon: toolbarAnimatedIcon(MessageSquareIcon),
            disabled: !doc,
            separatorBefore: true,
            onSelect: () => {
              setSidebarTab('annotations');
              if (!sidebarOpen) toggleSidebar();
            },
          },
        ],
      },
    },
    actions: [
      {
        id: 'pdf.sidebar',
        label: sidebarOpen
          ? t('pdf.hideSidebar', 'Hide PDF sidebar')
          : t('pdf.showSidebar', 'Show PDF sidebar'),
        icon: toolbarAnimatedIcon(sidebarOpen ? PanelLeftCloseIcon : PanelLeftOpenIcon),
        checked: sidebarOpen,
        onSelect: toggleSidebar,
      },
      {
        id: 'pdf.prev-page',
        label: t('pdf.prevPage', 'Previous page'),
        icon: toolbarAnimatedIcon(ChevronLeftIcon),
        disabled: !doc || currentPage <= 1,
        separatorBefore: true,
        onSelect: () => jumpToPage(currentPage - 1),
      },
      {
        id: 'pdf.page',
        label: `${t('pdf.page', 'Page')} ${currentPage}/${numPages || '–'}`,
        disabled: !doc,
        submenu: Array.from({ length: numPages }, (_, index) => index + 1)
          .filter((page) => numPages <= 50 || page === 1 || page === numPages || page % 10 === 0)
          .map((page) => ({
            id: `pdf.page.${page}`,
            label: `${t('pdf.page', 'Page')} ${page}`,
            checked: page === currentPage,
            onSelect: () => jumpToPage(page),
          })),
      },
      {
        id: 'pdf.next-page',
        label: t('pdf.nextPage', 'Next page'),
        icon: toolbarAnimatedIcon(ChevronRightIcon),
        disabled: !doc || currentPage >= numPages,
        onSelect: () => jumpToPage(currentPage + 1),
      },
      {
        id: 'pdf.zoom',
        label: `${t('pdf.zoom', 'Zoom')} ${zoomLabel}`,
        icon: ZoomIn,
        disabled: !doc,
        separatorBefore: true,
        submenu: [
          {
            id: 'pdf.fit-width',
            label: t('pdf.fitWidth', 'Fit width'),
            checked: zoomMode === 'fit-width',
            onSelect: () => setZoomMode('fit-width'),
          },
          {
            id: 'pdf.fit-page',
            label: t('pdf.fitPage', 'Fit page'),
            checked: zoomMode === 'fit-page',
            onSelect: () => setZoomMode('fit-page'),
          },
          ...ZOOM_STEPS.map((step) => ({
            id: `pdf.zoom.${step}`,
            label: `${Math.round(step * 100)}%`,
            checked: zoomMode === 'custom' && customScale === step,
            onSelect: () => setZoom(step),
          })),
        ],
      },
      {
        id: 'pdf.highlight-color',
        label: `${t('pdf.highlightColor', 'Highlight colour')}: ${highlightColor}`,
        icon: toolbarAnimatedIcon(PenToolIcon),
        disabled: !doc,
        separatorBefore: true,
        submenu: Object.keys(PDF_HIGHLIGHT_COLORS).map((color) => ({
          id: `pdf.highlight-color.${color}`,
          label: color,
          checked: highlightColor === color,
          onSelect: () => setHighlightColor(color),
        })),
      },
      {
        id: 'pdf.search',
        label: t('pdf.search', 'Search in document'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        disabled: !doc,
        onSelect: openSearch,
      },
      {
        id: 'pdf.zoom-out',
        label: t('pdf.zoomOut', 'Zoom out'),
        icon: ZoomOut,
        disabled: !doc,
        onSelect: () => handleCommand('zoom-out'),
      },
      {
        id: 'pdf.zoom-in',
        label: t('pdf.zoomIn', 'Zoom in'),
        icon: ZoomIn,
        disabled: !doc,
        onSelect: () => handleCommand('zoom-in'),
      },
      {
        id: 'pdf.highlight',
        label: t('pdf.highlightSelection', 'Highlight selection'),
        icon: toolbarAnimatedIcon(PenToolIcon),
        disabled: !doc,
        onSelect: highlightSelection,
      },
      {
        id: 'pdf.note',
        label: t('pdf.addNote', 'Add sticky note'),
        icon: toolbarAnimatedIcon(MessageSquareIcon),
        checked: notePlacement,
        disabled: !doc,
        onSelect: () => handleCommand('note'),
      },
      {
        id: 'pdf.rotate',
        label: t('pdf.rotate', 'Rotate'),
        icon: toolbarAnimatedIcon(RotateCwIcon),
        disabled: !doc,
        separatorBefore: true,
        onSelect: () => handleCommand('rotate'),
      },
      {
        id: 'pdf.invert',
        label: t('pdf.invert', 'Invert page colours (dark mode)'),
        icon: toolbarAnimatedIcon(ContrastIcon),
        checked: invert,
        disabled: !doc,
        onSelect: () => setInvertOverride(!invert),
      },
      {
        id: 'pdf.presentation',
        label: t('pdf.presentation', 'Presentation mode'),
        icon: toolbarAnimatedIcon(ExpandIcon),
        disabled: !doc,
        onSelect: () => void presentation(),
      },
      {
        id: 'pdf.download',
        label: t('pdf.download', 'Download PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        disabled: !doc,
        separatorBefore: true,
        onSelect: download,
      },
      {
        id: 'pdf.print',
        label: t('pdf.print', 'Print PDF'),
        icon: Printer,
        disabled: !doc,
        onSelect: print,
      },
    ],
    context: [
      {
        id: 'pdf.highlight',
        label: t('pdf.highlightSelection', 'Highlight selection'),
        icon: toolbarAnimatedIcon(PenToolIcon),
        shortcut: '⇧⌘H',
        disabled: !doc,
        onSelect: highlightSelection,
      },
      {
        id: 'pdf.note',
        label: t('pdf.addNote', 'Add sticky note'),
        icon: toolbarAnimatedIcon(MessageSquareIcon),
        shortcut: '⇧⌘N',
        disabled: !doc,
        onSelect: () => handleCommand('note'),
      },
      {
        id: 'pdf.search',
        label: t('pdf.search', 'Search in document'),
        icon: toolbarAnimatedIcon(SearchIcon),
        shortcut: '⌘F',
        disabled: !doc,
        separatorBefore: true,
        onSelect: openSearch,
      },
      {
        id: 'pdf.rotate',
        label: t('pdf.rotate', 'Rotate'),
        icon: toolbarAnimatedIcon(RotateCwIcon),
        disabled: !doc,
        onSelect: () => handleCommand('rotate'),
      },
      {
        id: 'pdf.download',
        label: t('pdf.download', 'Download PDF'),
        icon: toolbarAnimatedIcon(DownloadIcon),
        disabled: !doc,
        onSelect: download,
      },
      {
        id: 'pdf.print',
        label: t('pdf.print', 'Print PDF'),
        icon: Printer,
        disabled: !doc,
        onSelect: print,
      },
    ],
    status: doc
      ? [
          {
            id: 'pdf.status',
            label: `${title} · ${currentPage}/${numPages} · ${zoomLabel}`,
            icon: toolbarAnimatedIcon(FileTextIcon),
          },
        ]
      : [],
  });

  // ---- render ---------------------------------------------------------------
  const gate = !session ? (
    <SignInRequired />
  ) : loadError ? (
    isUnauthorized(loadError) ? (
      <SignInRequired />
    ) : (
      <PanelError
        title={t('pdf.openFailed', { title, defaultValue: `Could not open ${title}` })}
        error={loadError}
      />
    )
  ) : null;

  const highlightsByPage = new Map<number, PageSearchHighlight[]>();
  searchMatches.forEach((match, index) => {
    const entry = { rect: match.rect, rotation: match.rotation, active: index === activeMatch };
    highlightsByPage.set(match.page, [...(highlightsByPage.get(match.page) ?? []), entry]);
  });
  const annotationsByPage = new Map<number, PdfAnnotation[]>();
  for (const annotation of annotations) {
    annotationsByPage.set(annotation.page, [
      ...(annotationsByPage.get(annotation.page) ?? []),
      annotation,
    ]);
  }
  return { ...core, uploadFile, highlightsByPage, annotationsByPage, title, gate };
}
