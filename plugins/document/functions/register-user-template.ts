import type { DocumentTemplate } from './backstage';
import { isUserTemplateFile } from './is-user-template-file';

export function registerUserTemplate(
  list: DocumentTemplate[],
  fileName: string,
): DocumentTemplate[] {
  if (!isUserTemplateFile(fileName)) return list;
  const title = fileName.replace(/\.(dotx|dotm)$/i, '');
  const id = `custom:${title.toLowerCase()}`;
  if (list.some((item) => item.id === id)) return list;
  return [...list, { id, title, category: 'Custom', custom: true }];
}
