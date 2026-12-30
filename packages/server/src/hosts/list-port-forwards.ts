import { forwards, type PortForward } from './port-forwards';

export function listPortForwards(userId: string): PortForward[] {
  return [...forwards.values()].map((e) => e.info).filter((f) => f.userId === userId);
}
