import type { FormFieldError } from '@/lib/form-errors/form-error-types';
import type { ReviewEvent } from './thread-detail-types';

/** Review body is required to comment/request changes; approve may omit it. */
export function validateReviewSubmission({
  event,
  body,
  fieldId,
  label,
  message,
}: {
  event: ReviewEvent;
  body: string;
  fieldId: string;
  label: string;
  message: string;
}): FormFieldError[] {
  if (event === 'APPROVE' || body.trim()) return [];
  return [{ fieldId, label, message }];
}
