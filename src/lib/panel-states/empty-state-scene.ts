import type { EmptyStateScene } from '@/components/hairline/empty-state-scenes';

/** Why a panel is empty; each kind draws its own scene (UX §14). */
export type EmptyStateKind = 'nothing-yet' | 'no-results' | 'all-done' | 'offline' | 'no-data';

const SCENE_BY_KIND: Record<EmptyStateKind, EmptyStateScene> = {
  'nothing-yet': 'inbox',
  'no-results': 'search',
  'all-done': 'done',
  offline: 'offline',
  'no-data': 'chart',
};

/** The illustration scene for an empty kind; unknown kinds draw nothing-yet. */
export function emptyStateScene(kind: EmptyStateKind | undefined): EmptyStateScene {
  return kind ? SCENE_BY_KIND[kind] : 'inbox';
}
