import { forwards } from './port-forwards';

export function stopPortForward(userId: string, id: string): boolean {
  const entry = forwards.get(id);
  if (!entry || entry.info.userId !== userId) return false;
  entry.proc.kill();
  forwards.delete(id);
  return true;
}
