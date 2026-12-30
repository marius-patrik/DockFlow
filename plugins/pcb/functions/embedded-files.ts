import type { EmbeddedFile, ProjectFileText } from './project-lifecycle';

/** Embedded files manager inventory over the project file list. */
export function embeddedFiles(files: ProjectFileText[]): {
  files: EmbeddedFile[];
  totalBytes: number;
  byCategory: Record<EmbeddedFile['category'], number>;
} {
  const categoryOf = (path: string): EmbeddedFile['category'] | null => {
    const lower = path.toLowerCase();
    if (/\.(ttf|otf|woff2?)$/.test(lower)) return 'font';
    if (/\.pdf$/.test(lower)) return 'datasheet';
    if (/\.(step|stp|wrl|vrml|iges|igs|obj|stl)$/.test(lower)) return 'model-3d';
    if (/\.(png|jpe?g|svg|bmp)$/.test(lower)) return 'image';
    if (lower.includes('/embedded/') || lower.startsWith('embedded/')) return 'other';
    return null;
  };
  const found: EmbeddedFile[] = [];
  for (const file of files) {
    const category = categoryOf(file.path);
    if (!category) continue;
    found.push({
      path: file.path,
      category,
      bytes: new TextEncoder().encode(file.text).length,
    });
  }
  const byCategory: Record<EmbeddedFile['category'], number> = {
    font: 0,
    datasheet: 0,
    'model-3d': 0,
    image: 0,
    other: 0,
  };
  for (const file of found) byCategory[file.category] += 1;
  return {
    files: found.sort((a, b) => a.path.localeCompare(b.path)),
    totalBytes: found.reduce((sum, file) => sum + file.bytes, 0),
    byCategory,
  };
}
