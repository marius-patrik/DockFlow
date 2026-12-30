import type { BypassRequest } from '@dockflow/lib/github-security';
import { asRecord } from './github-security-as-record';

function actorName(value: unknown): string {
  const actor = asRecord(value);
  if (typeof actor.actor_name === 'string') return actor.actor_name;
  if (typeof actor.login === 'string') return actor.login;
  return 'unknown';
}

/**
 * Normalise one delegated-bypass request from the raw REST payload
 * (GET /repos/{owner}/{repo}/bypass-requests/secret-scanning).
 * Secret values never appear in that payload — only secret types and
 * file locations — and only those are carried through.
 */
export function mapBypassRequest(raw: unknown): BypassRequest {
  const request = asRecord(raw);
  const data = Array.isArray(request.data) ? request.data.map(asRecord) : [];
  const secretTypes = data
    .map((item) => item.secret_type)
    .filter((value): value is string => typeof value === 'string');
  const locations = data.flatMap((item) =>
    (Array.isArray(item.locations) ? item.locations.map(asRecord) : [])
      .map((location) => location.path)
      .filter((value): value is string => typeof value === 'string'),
  );
  const responses = (Array.isArray(request.responses) ? request.responses.map(asRecord) : []).map(
    (response) => ({
      id: typeof response.id === 'number' ? response.id : 0,
      reviewer: actorName(response.reviewer),
      status: typeof response.status === 'string' ? response.status : '',
      createdAt: typeof response.created_at === 'string' ? response.created_at : null,
    }),
  );
  return {
    id: typeof request.id === 'number' ? request.id : 0,
    number: typeof request.number === 'number' ? request.number : 0,
    status: typeof request.status === 'string' ? request.status : 'open',
    requester: actorName(request.requester),
    comment: typeof request.requester_comment === 'string' ? request.requester_comment : '',
    secretTypes,
    locations,
    createdAt: typeof request.created_at === 'string' ? request.created_at : null,
    expiresAt: typeof request.expires_at === 'string' ? request.expires_at : null,
    responses,
  };
}
