import { FilePlus2, FolderPlus, RefreshCw } from 'lucide-react';
import { FileTree, getFileTreeActions } from '@/components/FileTree';
import { useToolbarContributions } from '@/lib/toolbar';

/** Full Files tab: content is the shared file tree; tools live in the toolbar. */
export function FileExplorerPanel() {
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
    ],
  });
  return <FileTree />;
}
