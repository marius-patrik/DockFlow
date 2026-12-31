import { CHANNELS, type HostUpdateChannel } from './host-update-manifest';

export function assertChannel(channel: string): HostUpdateChannel {
  if (!(CHANNELS as string[]).includes(channel)) {
    throw new Error(`host update channel "${channel}" is not one of ${CHANNELS.join('|')}`);
  }
  return channel as HostUpdateChannel;
}
