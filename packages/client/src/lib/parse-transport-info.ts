import { parseSoapValue } from './parse-soap-value';
import type { TransportInfo } from './video-cast';

export function parseTransportInfo(xml: string): TransportInfo {
  return {
    state: parseSoapValue(xml, 'CurrentTransportState'),
    status: parseSoapValue(xml, 'CurrentTransportStatus'),
    speed: parseSoapValue(xml, 'CurrentSpeed'),
  };
}
