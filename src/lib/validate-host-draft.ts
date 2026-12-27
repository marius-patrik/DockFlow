import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';

/**
 * Add-SSH-host validation (UX phase 31): name and hostname are
 * required and the port must be a real port — previously an invalid
 * port silently fell back to 22 and Add just stayed disabled.
 */
export function validateHostDraft(
  draft: { name: string; hostname: string; port: string },
  messages: {
    required: string;
    portRange: string;
    labels: { name: string; hostname: string; port: string };
  },
): FormFieldError[] {
  const port = Number(draft.port);
  const portValid = Number.isInteger(port) && port >= 1 && port <= 65535;
  return collectFormErrors([
    {
      fieldId: 'host-name',
      label: messages.labels.name,
      message: draft.name.trim() ? null : messages.required,
    },
    {
      fieldId: 'host-hostname',
      label: messages.labels.hostname,
      message: draft.hostname.trim() ? null : messages.required,
    },
    {
      fieldId: 'host-port',
      label: messages.labels.port,
      message: portValid ? null : messages.portRange,
    },
  ]);
}
