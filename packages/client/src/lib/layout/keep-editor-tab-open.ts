import { keepPreviewOpen } from '@/lib/preview-tabs';
import { useAppStore } from '@/store/app-store';

/** Keep the named editor tab open permanently (ends preview state). */
export function keepEditorTabOpen(path: string) {
  const store = useAppStore.getState();
  store.setPreviewFile(keepPreviewOpen(store.previewFile, path));
}
