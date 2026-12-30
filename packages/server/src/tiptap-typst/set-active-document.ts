import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { rootState } from './active-references';

export function setActiveDocument(next: TiptapNode | null): void {
  rootState.current = next;
}
