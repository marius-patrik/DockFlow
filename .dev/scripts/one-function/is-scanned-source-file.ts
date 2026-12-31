import { toPosixPath } from '../posix-path';

/** Scope of the one-function-per-file measurement (PLAN row 41):
 * packages/ and apps/ TypeScript sources, excluding dependency
 * trees and the lint-exempt vendor trees (hairline, react-bits)
 * and declaration files. */
export function isScannedSourceFile(rawFile: string): boolean {
  const file = toPosixPath(rawFile);
  return (
    !file.includes('/node_modules/') &&
    !file.startsWith('node_modules/') &&
    !file.includes('/hairline/') &&
    !file.includes('/react-bits/') &&
    !file.endsWith('.d.ts')
  );
}
