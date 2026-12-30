import type { BlenderNodeGroupSocket } from '../scene-types';
import { normalizeGroupSocket } from './normalize-group-socket';

export function normalizeSocketList(value: unknown): BlenderNodeGroupSocket[] {
  const seen = new Set<string>();
  const sockets: BlenderNodeGroupSocket[] = [];
  for (const item of (Array.isArray(value) ? value : []).slice(0, 64)) {
    const socket = normalizeGroupSocket(item);
    if (!socket || seen.has(socket.name)) continue;
    seen.add(socket.name);
    sockets.push(socket);
  }
  return sockets;
}
