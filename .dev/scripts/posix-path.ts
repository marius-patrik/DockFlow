/**
 * Repo-relative paths are POSIX (`packages/client/src/…`) everywhere
 * they are compared: gate scopes, exclusion prefixes, baselines,
 * registries and known-findings maps are all written with forward
 * slashes. Filesystem enumeration is not: `globSync`, `readdirSync`
 * joins and `path.relative` return OS separators, so on the Windows
 * desktop runner the same file arrives as
 * `packages\client\src\…` and every `startsWith`/`includes`/equality
 * check against a POSIX scope silently misses — exclusions stop
 * excluding (vendor trees get gated) and scope checks stop matching
 * (gated trees go ungated). Normalize at the enumeration boundary
 * and in every exported predicate that takes a repo path, so a
 * gate's verdict is identical on Linux and Windows.
 */
export function toPosixPath(file: string): string {
  return file.replaceAll('\\', '/');
}
