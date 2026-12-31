import { activeEndpointState } from './active-endpoint-state';

export function isCurrentEndpointEpoch(candidate: number): boolean {
  return candidate === activeEndpointState.epoch;
}
