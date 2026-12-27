import { useTranslation } from 'react-i18next';
import { ChevronRight } from '@/components/AnimatedIcon';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { openPanel } from '@/lib/layout';

/**
 * `breadcrumbs.enabled`: slim path bar above the code editor. Folder
 * segments open Explorer; the file segment is the current editor.
 * Content, not a toolbar — navigation only, theme tokens only.
 */
export function EditorBreadcrumbs({ path }: { path: string }) {
  const { t } = useTranslation();
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  return (
    <nav
      data-editor-breadcrumbs
      aria-label={t('editorBreadcrumbs')}
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto px-2 py-0.5 text-xs text-muted-foreground"
    >
      {segments.map((segment, index) => {
        const isFile = index === segments.length - 1;
        const segmentPath = segments.slice(0, index + 1).join('/');
        return (
          <span key={segmentPath} className="flex shrink-0 items-center gap-0.5">
            {index > 0 ? <ChevronRight className="size-3 shrink-0" /> : null}
            {isFile ? (
              <span aria-current="page" className="flex items-center gap-1 px-1 text-foreground">
                <FileTypeIcon name={segment} />
                {segment}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => openPanel('files')}
                className="flex items-center gap-1 rounded-sm px-1 hover:bg-accent hover:text-accent-foreground"
              >
                <FolderTypeIcon name={segment} open={false} />
                {segment}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}
