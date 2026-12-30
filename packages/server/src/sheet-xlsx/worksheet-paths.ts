import { attr } from './attr';

export function worksheetPaths(workbookXml: string, relsXml: string): string[] {
  const targets = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(match[0], 'Id');
    const target = attr(match[0], 'Target');
    if (id && target) targets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''));
  }
  const paths: string[] = [];
  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const relId = attr(match[0], 'r:id');
    const target = relId ? targets.get(relId) : undefined;
    if (target) paths.push(target.startsWith('xl/') ? target : `xl/${target}`);
  }
  return paths;
}
