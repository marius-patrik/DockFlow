import type { CheckAnnotationSummary } from '@dockflow/lib/github-pr-readiness';

export function summariseAnnotations(
  annotations: Array<{ annotationLevel: string | null }>,
): CheckAnnotationSummary {
  const summary: CheckAnnotationSummary = { failure: 0, warning: 0, notice: 0, total: 0 };
  for (const annotation of annotations) {
    summary.total += 1;
    if (annotation.annotationLevel === 'failure') summary.failure += 1;
    else if (annotation.annotationLevel === 'warning') summary.warning += 1;
    else summary.notice += 1;
  }
  return summary;
}
