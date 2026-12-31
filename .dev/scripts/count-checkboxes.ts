import { parseRequirementsFile } from './requirements-rows';

export function countCheckboxes(text: string): { done: number; open: number } {
  const { rows } = parseRequirementsFile('.agents/requirements/count.md', text);
  return {
    done: rows.filter((r) => r.kind === 'checkbox' && r.state === 'done').length,
    open: rows.filter((r) => r.kind === 'checkbox' && r.state === 'open').length,
  };
}
