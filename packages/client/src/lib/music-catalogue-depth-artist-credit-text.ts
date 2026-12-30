import { asArray } from './music-catalogue-depth-as-array';
import { asRecord } from './music-catalogue-depth-as-record';
import { asString } from './music-catalogue-depth-as-string';

export function artistCreditText(raw: unknown): string {
  return asArray(raw)
    .map((credit) => {
      const entry = asRecord(credit);
      return `${asString(entry.name) || asString(asRecord(entry.artist).name)}${asString(entry.joinphrase)}`;
    })
    .join('')
    .trim();
}
