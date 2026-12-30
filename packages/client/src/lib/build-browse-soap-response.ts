import { escapeXml } from './escape-xml';
import { CONTENT_DIRECTORY_SERVICE } from './video-cast';

export function buildBrowseSoapResponse(didl: string, returned: number, total: number): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ' +
    's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:BrowseResponse xmlns:u="${CONTENT_DIRECTORY_SERVICE}">` +
    `<Result>${escapeXml(didl)}</Result>` +
    `<NumberReturned>${returned}</NumberReturned>` +
    `<TotalMatches>${total}</TotalMatches>` +
    '<UpdateID>1</UpdateID></u:BrowseResponse></s:Body></s:Envelope>'
  );
}
