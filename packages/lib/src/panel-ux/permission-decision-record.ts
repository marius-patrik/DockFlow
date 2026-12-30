import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type PermissionScope, permissionOptionScope } from './permission-option-scope';

/**
 * Audit record for one answered Agent permission request (UX §20
 * Agent panel): exact action, the choice made, its scope and when,
 * persisted in the conversation transcript beside the tool call it
 * authorised, so the trail survives reload and export. Raw input is
 * capped — the record proves what was approved, it is not a second
 * copy of a huge payload.
 */
export interface PermissionDecisionRecord {
  title: string;
  choice: string;
  scope: PermissionScope;
  remembered: boolean;
  cancelled: boolean;
  decidedAt: string;
  rawInput?: string | undefined;
}

const RAW_INPUT_MAX_CHARS = 2_000;

export function permissionDecisionRecord(input: {
  title: unknown;
  rawInput?: unknown;
  optionName?: unknown;
  optionKind?: unknown;
  cancelled: boolean;
  decidedAt: Date;
}): PermissionDecisionRecord {
  const scope = input.cancelled
    ? { scope: 'unknown' as PermissionScope, remembered: false }
    : permissionOptionScope(input.optionKind, input.optionName);
  let rawInput: string | undefined;
  if (input.rawInput !== undefined) {
    try {
      const text =
        typeof input.rawInput === 'string' ? input.rawInput : JSON.stringify(input.rawInput);
      if (text) rawInput = text.slice(0, RAW_INPUT_MAX_CHARS);
    } catch (error) {
      ignoreCaughtError(
        'serialize permission raw input',
        error,
        'an unserializable tool input is recorded without its payload',
      );
      rawInput = undefined;
    }
  }
  return {
    title: typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Tool call',
    choice:
      typeof input.optionName === 'string' && input.optionName.trim()
        ? input.optionName.trim()
        : input.cancelled
          ? 'Cancelled'
          : 'Selected',
    scope: scope.scope,
    remembered: scope.remembered,
    cancelled: input.cancelled,
    decidedAt: input.decidedAt.toISOString(),
    ...(rawInput ? { rawInput } : {}),
  };
}
