import type { NormalizedRlsContext, RlsContext } from './rls-context';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fail-closed validation shared by every RLS entry point: an empty
 * principal or a non-uuid workspace throws before anything runs,
 * and a context naming neither a user nor the system path is
 * refused — a transaction must say who it is. Never coerces to a
 * permissive default.
 */
export function validateRlsContext(context: RlsContext): NormalizedRlsContext {
  const userId = context.userId?.trim() ? context.userId.trim() : null;
  if (context.userId != null && !userId) throw new Error('RLS user id must not be empty');
  const workspaceId = context.workspaceId?.trim() ? context.workspaceId.trim() : null;
  if (context.workspaceId != null && (!workspaceId || !UUID_RE.test(workspaceId))) {
    throw new Error('RLS workspace id must be a uuid');
  }
  const shareTokenHash = context.shareTokenHash?.trim() ? context.shareTokenHash.trim() : null;
  if (
    context.shareTokenHash != null &&
    (!shareTokenHash || !/^[0-9a-f]{64}$/.test(shareTokenHash))
  ) {
    throw new Error('RLS share token hash must be sha256 hex');
  }
  if (!userId && !context.systemActor && !shareTokenHash) {
    throw new Error('RLS context needs a user id, the system path, or a share token');
  }
  return { userId, workspaceId, systemActor: context.systemActor === true, shareTokenHash };
}
