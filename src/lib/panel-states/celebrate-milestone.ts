import { toast } from '@/components/ui/toast';
import { claimMilestone } from './claim-milestone';

/**
 * Celebratory success (UX §3): a small once-only toast for a milestone
 * (first commit, vault created, profile saved). Returns true when the
 * milestone fired; later occurrences stay with the quiet confirmation.
 */
export function celebrateMilestone(input: {
  id: string;
  title: string;
  description?: string | undefined;
}): boolean {
  if (!claimMilestone(input.id)) return false;
  toast.add({
    type: 'success',
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
  });
  return true;
}
