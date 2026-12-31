import { seenState } from './active-heading-labels';

export function resetHeadingLabels(): void {
  seenState.current = new Map();
}
