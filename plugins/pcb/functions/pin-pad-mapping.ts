import type { PinPadMapping } from './footprint-checks';
import type { EditableFootprint } from './footprint-editor';

export function pinPadMapping(pinNumbers: string[], footprint: EditableFootprint): PinPadMapping {
  const pins = new Set(pinNumbers.map((number) => number.toUpperCase()));
  const pads = new Set(footprint.pads.map((pad) => pad.number.toUpperCase()).filter(Boolean));
  const matched = [...pins].filter((number) => pads.has(number)).sort();
  const pinsWithoutPads = [...pins].filter((number) => !pads.has(number)).sort();
  // Exposed-pad / mechanical pads legitimately have no symbol pin.
  const padsWithoutPins = [...pads]
    .filter((number) => !pins.has(number) && number !== 'EP' && number !== 'MP')
    .sort();
  return {
    matched,
    pinsWithoutPads,
    padsWithoutPins,
    ok: pinsWithoutPads.length === 0 && padsWithoutPins.length === 0,
  };
}
