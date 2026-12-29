/** The SDK request overloads surface session/new's response as unknown. */
export function createdSessionId(created: unknown): string {
  if (
    created &&
    typeof created === 'object' &&
    'sessionId' in created &&
    typeof created.sessionId === 'string' &&
    created.sessionId
  ) {
    return created.sessionId;
  }
  throw new Error('Agent did not return a session id from session/new');
}
