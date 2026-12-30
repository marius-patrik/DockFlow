import type { z } from 'zod';
import { sessionForPath } from '../session-for-path';
import { checkedPath } from './checked-path';
import type { positionInput } from './router-inputs';

export async function positionTool(
  userId: string,
  method: string,
  input: z.infer<typeof positionInput>,
  extra: Record<string, unknown> = {},
): Promise<{ workspaceRoot: string; result: unknown }> {
  const relPath = checkedPath(input.path);
  const { session, workspaceRoot } = await sessionForPath(userId, relPath);
  const result = await session.positionRequest(method, relPath, input.line, input.character, extra);
  return { workspaceRoot, result };
}
