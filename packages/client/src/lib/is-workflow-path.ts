/** `.github/workflows/<name>.yml|yaml` with a plain filename only. */
export function isWorkflowPath(path: string): boolean {
  return /^\.github\/workflows\/[A-Za-z0-9_.-]+\.ya?ml$/.test(path.trim());
}
