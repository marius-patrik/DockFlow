import { IMAGE_EXTENSIONS, POSTER_NAMES } from './video-metadata';

/** Rank folder-art candidates for a media file: same-stem image first,
 * then poster/folder/cover conventions, then any image. Returns the
 * candidate file names best-first. */
export function rankPosterCandidates(mediaFileName: string, folderFiles: string[]): string[] {
  const stem = mediaFileName.replace(/\.[^.]+$/, '').toLowerCase();
  const scored: Array<{ name: string; score: number }> = [];
  for (const file of folderFiles) {
    const dot = file.lastIndexOf('.');
    if (dot < 0) continue;
    const ext = file.slice(dot).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) continue;
    const base = file.slice(0, dot).toLowerCase();
    let score = 0;
    if (base === stem) score = 100;
    else if (base === `${stem}-poster` || base === `${stem}_poster`) score = 95;
    else {
      const index = POSTER_NAMES.indexOf(base);
      if (index >= 0) score = 90 - index;
      else if (base.includes('poster') || base.includes('cover')) score = 50;
      else score = 10;
    }
    scored.push({ name: file, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map((s) => s.name);
}
