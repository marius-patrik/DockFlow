import { sessions } from './host';
import { sessionById } from './session-by-id';

/** Stop a running server; next matching file/agent call restarts it. */
export async function stopLanguageServer(userId: string, serverId: string): Promise<void> {
  const { session } = await sessionById(userId, serverId);
  await session.stop();
  sessions.delete(session.key);
}
