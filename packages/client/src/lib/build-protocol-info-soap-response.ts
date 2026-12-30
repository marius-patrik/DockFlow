import { escapeXml } from './escape-xml';
import { CONNECTION_MANAGER_SERVICE } from './video-cast';

export function buildProtocolInfoSoapResponse(): string {
  const source = [
    'http-get:*:video/mp4:*',
    'http-get:*:video/x-matroska:*',
    'http-get:*:video/mpeg:*',
    'http-get:*:video/webm:*',
    'http-get:*:audio/mpeg:*',
    'http-get:*:audio/aac:*',
  ].join(',');
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" ' +
    's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
    `<s:Body><u:GetProtocolInfoResponse xmlns:u="${CONNECTION_MANAGER_SERVICE}">` +
    `<Source>${escapeXml(source)}</Source><Sink></Sink>` +
    '</u:GetProtocolInfoResponse></s:Body></s:Envelope>'
  );
}
