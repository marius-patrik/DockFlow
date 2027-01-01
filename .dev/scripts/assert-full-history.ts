/**
 * Count-derived versioning needs the full history: in a shallow
 * checkout `git rev-list --count HEAD` is 1 and the stamp would be
 * `0.1.1`/`0.1.0` while the manifest carries the real build
 * (issue #1905). Refuse instead of stamping a plausible wrong
 * version; build jobs pass the canonical version explicitly.
 */
export function assertFullHistory(isShallowRepository: boolean): void {
  if (isShallowRepository) {
    throw new Error(
      'shallow checkout: the commit count here is not the build number; ' +
        'fetch full history (fetch-depth: 0) or pass --stamp-version <version> ' +
        'from the job that computed it',
    );
  }
}
