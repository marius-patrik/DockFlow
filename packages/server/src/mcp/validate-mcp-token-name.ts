/** Fail-closed token-name validation for creation. */
export function validateMcpTokenName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('MCP token name must not be empty');
  if (trimmed.length > 80) throw new Error('MCP token name must be at most 80 characters');
  return trimmed;
}
