import { PROVISION_TOOLS, type ProvisionTool } from './provision-tools';

export function selectTools(ids: string[]): ProvisionTool[] {
  if (ids.length === 0) return PROVISION_TOOLS;
  const unknown = ids.filter((id) => !PROVISION_TOOLS.some((tool) => tool.id === id));
  if (unknown.length > 0) throw new Error(`unknown tool(s): ${unknown.join(', ')}`);
  return PROVISION_TOOLS.filter((tool) => ids.includes(tool.id));
}
