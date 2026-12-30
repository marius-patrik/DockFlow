import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { rootState } from './active-references';

export function getActiveDocument(): TiptapNode | null {
  return rootState.current;
}
