import type { ViewedState } from './github-diff';

/** Normalise a GraphQL viewerViewedState value; junk becomes UNVIEWED. */
export function normaliseViewedState(value: unknown): ViewedState {
  return value === 'VIEWED' || value === 'DISMISSED' ? value : 'UNVIEWED';
}
