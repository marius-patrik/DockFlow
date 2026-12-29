export type RebaseAction = 'pick' | 'drop' | 'squash' | 'reword';

export interface RebaseStep {
  hash: string;
  action: RebaseAction;
  /** New subject/body for reword steps. */
  message?: string | undefined;
}

/** Shell-quote one argument for the todo `exec` line (POSIX sh). */
function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * Interactive-rebase todo file for steps in oldest-first order.
 * Reword is pick + `exec git commit --amend` so no editor is ever
 * needed mid-rebase; squash relies on GIT_EDITOR=true accepting the
 * combined message. Returns null when the plan cannot run: no steps,
 * everything dropped, first kept step is a squash (nothing to squash
 * into), or a reword without a message.
 */
export function buildRebaseTodo(steps: readonly RebaseStep[]): string | null {
  if (steps.length === 0) return null;
  const kept = steps.filter((step) => step.action !== 'drop');
  if (kept.length === 0) return null;
  if (kept[0]?.action === 'squash') return null;
  const lines: string[] = [];
  for (const step of steps) {
    if (!/^[0-9a-f]{7,64}$/i.test(step.hash)) return null;
    if (step.action === 'drop') {
      lines.push(`drop ${step.hash}`);
    } else if (step.action === 'squash') {
      lines.push(`squash ${step.hash}`);
    } else if (step.action === 'reword') {
      const message = step.message?.trim();
      if (!message) return null;
      lines.push(`pick ${step.hash}`);
      lines.push(`exec git commit --amend -m ${shellQuote(message)}`);
    } else {
      lines.push(`pick ${step.hash}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
