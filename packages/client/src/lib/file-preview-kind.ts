import { type FilePreviewKind, IMAGE_EXTENSIONS } from '@dockflow/lib/github-code';

/** How the file view renders a path before looking at its bytes. */
export function filePreviewKind(path: string): FilePreviewKind {
  const name = path.split('/').pop()?.toLowerCase() ?? '';
  const extension = name.includes('.') ? (name.split('.').pop() ?? '') : '';
  if (extension === 'md' || extension === 'markdown') return 'markdown';
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (extension === 'csv' || extension === 'tsv') return 'csv';
  if (extension === 'ipynb') return 'notebook';
  if (extension === 'pdf') return 'pdf';
  if (extension === 'geojson') return 'geojson';
  if (extension === 'stl') return 'stl';
  return 'code';
}
