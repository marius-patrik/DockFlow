import { FORMAT_EXTENSIONS } from './update-pr-branches';

/** Files Biome formatting bot-pushes: PR-changed, still present, formattable. */
export function formattableFiles(changed: string[], present: (path: string) => boolean): string[] {
  return changed.filter((path) => {
    const dot = path.lastIndexOf('.');
    return dot > 0 && FORMAT_EXTENSIONS.has(path.slice(dot)) && present(path);
  });
}
