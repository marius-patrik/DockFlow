export interface PortForward {
  id: string;
  userId: string;
  hostId: number;
  localPort: number;
  remoteHost: string;
  remotePort: number;
}

export const forwards = new Map<
  string,
  { info: PortForward; proc: ReturnType<typeof Bun.spawn> }
>();
