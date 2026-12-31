import { parseRelTime } from './parse-rel-time';
import { parseSoapValue } from './parse-soap-value';
import type { PositionInfo } from './video-cast';

export function parsePositionInfo(xml: string): PositionInfo {
  return {
    trackUri: parseSoapValue(xml, 'TrackURI'),
    durationSec: parseRelTime(parseSoapValue(xml, 'TrackDuration')),
    positionSec: parseRelTime(parseSoapValue(xml, 'RelTime')),
  };
}
