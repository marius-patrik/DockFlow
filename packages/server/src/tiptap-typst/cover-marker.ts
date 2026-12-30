import { coverTemplate } from '@dockflow/client/lib/document/cover-template';
import type { TiptapNode } from '@dockflow/client/lib/document-types';

export function coverMarker(node: TiptapNode): string | null {
  const field = node.attrs?.coverField;
  if (typeof field !== 'string') return null;
  const template = coverTemplate(node.attrs?.coverTemplate).id;
  return `// dockflow-cover: ${template}/${field}`;
}
