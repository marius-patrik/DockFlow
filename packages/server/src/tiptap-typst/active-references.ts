import type { TiptapNode } from '@dockflow/lib/document-types';

/** Document root for the current synchronous serialize pass (§7). */
export const rootState: { current: TiptapNode | null } = { current: null };
