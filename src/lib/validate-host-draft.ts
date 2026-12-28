import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import type { FormFieldError } from '@/lib/form-errors/form-error-types';

/**
 * Add-SSH-host validation (UX phase 31): name and hostname are
 * required and the port must be a real port — previously an invalid
 * port silently fell back to 22 and Add just stayed disabled.
 */
export function validateHostDraft(
  draft: {
    name: string;
    hostname: string;
    port: string;
    /** Field-id prefix when two host forms can mount together. */
    prefix?: string;
    /** Keychain auth needs the credential item it will read. */
    authMethod?: string;
    credentialItemId?: string;
  },
  messages: {
    required: string;
    portRange: string;
    labels: { name: string; hostname: string; port: string; credentialItem?: string };
  },
): FormFieldError[] {
  const prefix = draft.prefix ?? 'host';
  const port = Number(draft.port);
  const portValid = Number.isInteger(port) && port >= 1 && port <= 65535;
  const credentialRequired =
    draft.authMethod?.startsWith('keychain') && !draft.credentialItemId?.trim();
  return collectFormErrors([
    {
      fieldId: `${prefix}-name`,
      label: messages.labels.name,
      message: draft.name.trim() ? null : messages.required,
    },
    {
      fieldId: `${prefix}-hostname`,
      label: messages.labels.hostname,
      message: draft.hostname.trim() ? null : messages.required,
    },
    {
      fieldId: `${prefix}-port`,
      label: messages.labels.port,
      message: portValid ? null : messages.portRange,
    },
    {
      fieldId: `${prefix}-credential`,
      label: messages.labels.credentialItem ?? 'Keychain item',
      message: credentialRequired ? messages.required : null,
    },
  ]);
}
