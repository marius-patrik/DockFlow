import type { TiptapNode } from '@dockflow/lib/document-types';
import { coverTemplate } from '@dockflow/plugin-document/functions/insert-pages';

export function coverMarker(node: TiptapNode): string | null {
  const field = node.attrs?.coverField;
  if (typeof field !== 'string') return null;
  const template = coverTemplate(node.attrs?.coverTemplate).id;
  return `// dockflow-cover: ${template}/${field}`;
}
