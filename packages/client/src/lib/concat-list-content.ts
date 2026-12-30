/** Concat demuxer list file content (paths single-quote escaped). */
export function concatListContent(absPaths: string[]): string {
  return absPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n') + '\n';
}
