import type { CadAccessibilityState } from '../cad-types';

/** Alt text for a component/render, falling back to its name. */
export function altTextFor(
  state: CadAccessibilityState,
  kind: 'design' | 'component' | 'render',
  id: string,
  fallbackName: string,
): string {
  const stored =
    kind === 'design'
      ? state.designAltText
      : kind === 'component'
        ? state.componentAltText[id]
        : state.renderAltText[id];
  return stored?.trim() ? stored : fallbackName;
}
