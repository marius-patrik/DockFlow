import { summariseWorkflowYaml } from '@dockflow/lib/summarise-workflow-yaml';

/**
 * Shape validation before a workflow file is committed: the checks
 * GitHub itself rejects on (tabs, missing triggers/jobs) plus size.
 * Returns human-readable problems; empty means saveable.
 */
export function validateWorkflowYaml(yaml: string): string[] {
  const problems: string[] = [];
  if (!yaml.trim()) return ['Workflow file is empty.'];
  if (yaml.length > 256_000) problems.push('Workflow file is larger than 256 KB.');
  if (/^\t/m.test(yaml) || /^ +\t/m.test(yaml))
    problems.push('YAML indentation must use spaces, not tabs.');
  const summary = summariseWorkflowYaml(yaml);
  if (summary.triggers.length === 0)
    problems.push('No trigger found: add an `on:` block (push, pull_request, workflow_dispatch…).');
  if (summary.jobs.length === 0)
    problems.push('No jobs found: add a `jobs:` block with at least one job.');
  if (!/runs-on:/.test(yaml) && !/uses:\s*\S+\/\.github\/workflows\//.test(yaml))
    problems.push(
      'No `runs-on:` found: every job needs a runner (or a reusable-workflow `uses:`).',
    );
  return problems;
}
