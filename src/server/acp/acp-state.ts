import type { AcpSession } from './acp-types';

/** Live ACP sessions by Dockflow-side session id. */
export const sessions = new Map<string, AcpSession>();
