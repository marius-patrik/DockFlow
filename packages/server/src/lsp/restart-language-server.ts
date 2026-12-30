import { sessions } from './host';
import { sessionById } from './session-by-id';

export async function restartLanguageServer(userId: string, serverId: string): Promise<void> {
  const { session } = await sessionById(userId, serverId);
  await session.stop();
  sessions.delete(session.key);
  const { session: fresh } = await sessionById(userId, serverId);
  await fresh.ensureStarted();
}
