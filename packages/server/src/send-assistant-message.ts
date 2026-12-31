import { randomUUID } from 'node:crypto';
import { rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BridgeUser } from './assistant';
import { ensureBridgeDirs } from './ensure-bridge-dirs';
import { resolveServerPort } from './resolve-server-config';
/** Write inbox/<uuid>.json atomically (tmp file + rename in the same dir). */
export async function sendAssistantMessage(
  sender: BridgeUser,
  text: string,
  context?: unknown[],
): Promise<{ id: string }> {
  const dirs = await ensureBridgeDirs();
  const id = randomUUID();
  const payload = {
    id,
    ts: new Date().toISOString(),
    user: { id: sender.id, email: sender.email, name: sender.name },
    text,
    // Context bus items, additive (.agents/notes/plans/context-bus.md §4).
    ...(context && context.length > 0 ? { context } : {}),
    // Entire app API as MCP (.agents/notes/plans/mcp-app-api.md): Assistant can call
    // Dockflow directly with the bearer token from Dockflow's .env
    // (DOCKFLOW_MCP_TOKEN); the token itself never enters the payload.
    mcp: {
      url: `http://127.0.0.1:${resolveServerPort(process.env)}/api/mcp`,
      auth: 'Bearer DOCKFLOW_MCP_TOKEN',
      bearerConfigured: Boolean(process.env.DOCKFLOW_MCP_TOKEN),
    },
  };
  const tmp = path.join(dirs.inbox, `.${id}.tmp-${randomUUID()}`);
  await writeFile(tmp, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  await rename(tmp, path.join(dirs.inbox, `${id}.json`));
  return { id };
}
