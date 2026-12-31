import { escapeXml } from './escape-xml';
import { CONNECTION_MANAGER_SERVICE, CONTENT_DIRECTORY_SERVICE } from './video-cast';

export function buildDeviceDescription(baseUrl: string, name: string, uuid: string): string {
  const base = baseUrl.replace(/\/$/, '');
  const service = (type: string, id: string, control: string) =>
    `<service><serviceType>${type}</serviceType><serviceId>${id}</serviceId>` +
    `<controlURL>${base}/${control}</controlURL>` +
    `<eventSubURL>${base}/${control}/events</eventSubURL>` +
    `<SCPDURL>${base}/${control}.xml</SCPDURL></service>`;
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<root xmlns="urn:schemas-upnp-org:device-1-0">' +
    '<specVersion><major>1</major><minor>0</minor></specVersion>' +
    `<URLBase>${escapeXml(base)}/</URLBase>` +
    '<device>' +
    '<deviceType>urn:schemas-upnp-org:device:MediaServer:1</deviceType>' +
    `<friendlyName>${escapeXml(name)}</friendlyName>` +
    '<manufacturer>Dockflow</manufacturer>' +
    '<modelName>Dockflow Video Library</modelName>' +
    '<modelNumber>1</modelNumber>' +
    `<UDN>uuid:${escapeXml(uuid)}</UDN>` +
    '<dlna:X_DLNADOC xmlns:dlna="urn:schemas-dlna-org:device-1-0">DMS-1.50</dlna:X_DLNADOC>' +
    '<serviceList>' +
    service(
      CONTENT_DIRECTORY_SERVICE,
      'urn:upnp-org:serviceId:ContentDirectory',
      'content-directory',
    ) +
    service(
      CONNECTION_MANAGER_SERVICE,
      'urn:upnp-org:serviceId:ConnectionManager',
      'connection-manager',
    ) +
    '</serviceList></device></root>'
  );
}
