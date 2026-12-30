import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { writeClipboardText } from '@/lib/clipboard';
import { editorBreadcrumbSegments } from '@/lib/editor-breadcrumb-segments';
import { FileTypeIcon } from '@/lib/file-type-icon';
import { FolderTypeIcon } from '@/lib/folder-type-icon';
import { openPanel } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';

/**
 * `breadcrumbs.enabled`: slim path bar above the code editor. Every
 * segment reveals its own path in Explorer — a folder segment lands
 * on that folder, the file segment on the open file — instead of
 * merely opening Explorer wherever it last was. Content, not a
 * toolbar — navigation only. Geometry/colours come from the
 * `--breadcrumb-*` theme vars (§T); profiles set them as data.
 */
export function EditorBreadcrumbs({ path }: { path: string }) {
  const { t } = useTranslation();
  const segments = editorBreadcrumbSegments(path);
  if (segments.length === 0) return null;
  const reveal = (segmentPath: string) => {
    useAppStore.getState().requestExplorerReveal(segmentPath);
    openPanel('files');
  };
  return (
    <nav
      data-editor-breadcrumbs
      aria-label={t('editorBreadcrumbs')}
      className="flex min-w-0 items-center overflow-x-auto"
    >
      {segments.map((segment, index) => (
        <span key={segment.path} data-breadcrumb-segment className="flex shrink-0 items-center">
          {index > 0 ? (
            <span data-breadcrumb-separator className="flex shrink-0 items-center">
              <ChevronRight className="size-3.5" />
            </span>
          ) : null}
          <Button
            variant="plain"
            size="none"
            type="button"
            onClick={() => reveal(segment.path)}
            aria-current={segment.isFile ? 'page' : undefined}
            aria-label={segment.path}
            data-breadcrumb-item
            data-breadcrumb-path={segment.path}
            className="flex items-center"
          >
            {segment.isFile ? (
              <FileTypeIcon name={segment.name} />
            ) : (
              <FolderTypeIcon name={segment.name} open={false} />
            )}
            {segment.name}
          </Button>
        </span>
      ))}
      <Tip content={t('panelStates.copyPath')}>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('panelStates.copyPath')}
          data-breadcrumb-copy
          className="ms-1 flex shrink-0 items-center"
          onClick={() => void writeClipboardText(path, { source: 'File path' })}
        >
          <Copy className="size-3.5" />
        </Button>
      </Tip>
    </nav>
  );
}
