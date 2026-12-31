import { activeEndpointState } from './active-endpoint-state';

/** Increments on every server switch; async work captures and rechecks it. */
export function currentEndpointEpoch(): number {
  return activeEndpointState.epoch;
}
