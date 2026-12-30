import type { ReadonlyToggleResult } from '@dockflow/plugin-code/functions/readonly-editor';

export function toggleReadonlyPath(
  paths: readonly string[],
  path: string,
  dirty: boolean,
): ReadonlyToggleResult {
  if (paths.includes(path)) {
    return { paths: paths.filter((entry) => entry !== path), changed: true, refusal: null };
  }
  if (dirty) return { paths: [...paths], changed: false, refusal: 'dirty' };
  return { paths: [...paths, path], changed: true, refusal: null };
}
