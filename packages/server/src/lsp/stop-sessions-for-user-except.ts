import { sessions } from './host';

/** Host-switch teardown: stop this user's sessions on other hosts. */
export async function stopSessionsForUserExcept(
  userId: string,
  exceptHostId: string | number,
): Promise<void> {
  const stops: Promise<void>[] = [];
  for (const session of [...sessions.values()]) {
    if (session.userId === userId && String(session.host.id) !== String(exceptHostId)) {
      sessions.delete(session.key);
      stops.push(session.stop());
    }
  }
  await Promise.all(stops);
}
