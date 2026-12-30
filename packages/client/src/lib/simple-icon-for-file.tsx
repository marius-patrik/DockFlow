import { byExtension, byFilename } from '@dockflow/plugin-explorer/components/file-icons';
import type { SimpleIcon } from '@/lib/brand-icons';

export function simpleIconForFile(name: string): SimpleIcon | null {
  const lower = name.toLowerCase();
  if (byFilename[lower]) return byFilename[lower];
  const extension = lower.includes('.') ? lower.split('.').pop() : undefined;
  return (extension && byExtension[extension]) || null;
}
