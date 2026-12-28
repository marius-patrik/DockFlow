import { useTranslation } from 'react-i18next';
import { ChevronRight } from '@/components/AnimatedIcon';
import { FileTypeIcon, FolderTypeIcon } from '@/lib/file-icons';
import { openPanel } from '@/lib/layout';

/**
 * `breadcrumbs.enabled`: slim path bar above the code editor. Folder
 * segments open Explorer; the file segment is the current editor.
 * Content, not a toolbar — navigation only. Geometry/colours come
 * from the `--breadcrumb-*` theme vars (§T); profiles set them as data.
 */
export function EditorBreadcrumbs({ path }: { path: string }) {
  const { t } = useTranslation();
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  return (
    <nav
      data-editor-breadcrumbs
      aria-label={t('editorBreadcrumbs')}
      data-editor-breadcrumbs
      className="flex min-w-0 items-center overflow-x-auto"
    >
      {segments.map((segment, index) => {
        const isFile = index === segments.length - 1;
        const segmentPath = segments.slice(0, index + 1).join('/');
        return (
          <span key={segmentPath} data-breadcrumb-segment className="flex shrink-0 items-center">
            {index > 0 ? (
              <span data-breadcrumb-separator className="flex shrink-0 items-center">
                <ChevronRight className="size-3.5" />
              </span>
            ) : null}
            {isFile ? (
              <span aria-current="page" data-breadcrumb-item className="flex items-center">
                <FileTypeIcon name={segment} />
                {segment}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => openPanel('files')}
                data-breadcrumb-item
                className="flex items-center"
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
