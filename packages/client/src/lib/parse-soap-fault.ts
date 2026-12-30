import { parseSoapValue } from './parse-soap-value';

export function parseSoapFault(xml: string): string | null {
  if (!/Fault/i.test(xml)) return null;
  const description = parseSoapValue(xml, 'errorDescription');
  const code = parseSoapValue(xml, 'errorCode');
  const faultString = parseSoapValue(xml, 'faultstring');
  if (description) return code ? `${description} (UPnP error ${code})` : description;
  return faultString;
}
