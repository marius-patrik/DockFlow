import { FileText, FolderPlus, FolderTree, RefreshCw } from '@dockflow/lib/components/AnimatedIcon';
import { fileSearchSuggestions, useOmnibarContribution } from '@dockflow/lib/omnibar';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { FilePlus2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getExplorerHost } from './explorer-host/get-explorer-host';
import { FileTree, getFileTreeActions } from './FileTree';
import { NodeTrashDialog } from './NodeTrashDialog';

/** Full Files tab: content is the shared file tree; tools live in the toolbar. */
export function FileExplorerPanel() {
  const { t } = useTranslation();
  const client = getExplorerHost().useExplorerClient();
  const openFile = getExplorerHost().useOpenFile();
  const recentFiles = getExplorerHost().useRecentFiles();
  const [trashOpen, setTrashOpen] = useState(false);

  useOmnibarContribution('files', {
    placeholder: t('omnibar.filesPlaceholder', { defaultValue: 'Search files…' }),
    modeLabel: t('files'),
    icon: FolderTree,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No files match' }),
    suggestions: async (query) => {
      if (!query.trim()) {
        return recentFiles.slice(0, 8).map((path) => ({
          id: `recent:${path}`,
          label: path,
          icon: FileText,
          value: path,
          group: t('recentFiles'),
          onSelect: () => openFile(path),
        }));
      }
      return fileSearchSuggestions(client, query, openFile, 12, FileText);
    },
    onSubmit: async (value) => {
      const results = await fileSearchSuggestions(client, value, openFile, 1);
      results[0]?.onSelect?.();
    },
  });

  useToolbarContributions('files', {
    menus: {
      file: [
        {
          id: 'files.new-file',
          label: 'New file…',
          icon: FilePlus2,
          onSelect: () => getFileTreeActions()?.newFile(),
        },
        {
          id: 'files.new-folder',
          label: 'New folder…',
          icon: FolderPlus,
          onSelect: () => getFileTreeActions()?.newFolder(),
        },
      ],
      view: [
        {
          id: 'files.refresh',
          label: 'Refresh files',
          icon: RefreshCw,
          onSelect: () => getFileTreeActions()?.refresh(),
        },
        {
          id: 'files.node-trash',
          label: t('nodeTrash.title'),
          icon: Trash2,
          onSelect: () => setTrashOpen(true),
        },
      ],
    },
    context: [
      {
        id: 'files.new-file',
        label: 'New file…',
        icon: FilePlus2,
        onSelect: () => getFileTreeActions()?.newFile(),
      },
      {
        id: 'files.new-folder',
        label: 'New folder…',
        icon: FolderPlus,
        onSelect: () => getFileTreeActions()?.newFolder(),
      },
      {
        id: 'files.refresh',
        label: 'Refresh files',
        icon: RefreshCw,
        onSelect: () => getFileTreeActions()?.refresh(),
      },
    ],
    actions: [
      {
        id: 'files.new-file',
        label: 'New file',
        icon: FilePlus2,
        onSelect: () => getFileTreeActions()?.newFile(),
      },
      {
        id: 'files.new-folder',
        label: 'New folder',
        icon: FolderPlus,
        onSelect: () => getFileTreeActions()?.newFolder(),
      },
      {
        id: 'files.refresh',
        label: 'Refresh files',
        icon: RefreshCw,
        onSelect: () => getFileTreeActions()?.refresh(),
      },
      {
        id: 'files.node-trash',
        label: t('nodeTrash.title'),
        icon: Trash2,
        onSelect: () => setTrashOpen(true),
      },
    ],
  });
  // Unified file tree, comfortable density; sidebar Files view is the
  // same component compact (see SidebarSection). The node trash bin
  // (every file-like kind) opens from the toolbar/View menu above.
  return (
    <>
      <FileTree density="comfortable" />
      <NodeTrashDialog open={trashOpen} onOpenChange={setTrashOpen} />
    </>
  );
}
