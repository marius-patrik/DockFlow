import type { WindowsMeta } from '@/lib/window-manager/workspace-model';
import { windowsMeta } from './set-windows-meta';

export function getWindowsMeta(): WindowsMeta {
  return windowsMeta;
}
