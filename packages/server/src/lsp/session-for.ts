import type { HostInfo } from '@dockflow/client/lib/host-types';
import { sessions } from './host';
import type { LanguageServerDefinition } from './registry';
import { LspSession } from './session';

export function sessionFor(
  userId: string,
  workspaceRoot: string,
  definition: LanguageServerDefinition,
  host?: HostInfo,
): LspSession {
  const key = `${userId}\n${host?.id ?? 'local'}\n${workspaceRoot}\n${definition.id}`;
  let session = sessions.get(key);
  if (!session || session.state === 'stopped' || session.state === 'failed') {
    session = new LspSession(userId, workspaceRoot, definition, host);
    sessions.set(key, session);
  }
  return session;
}
