import type { UpnpDevice } from './video-streaming';
import { xmlTag } from './video-streaming-xml-tag';

export function parseUpnpDeviceDescription(xml: string, baseUrl: string): UpnpDevice {
  const serviceControl = (serviceType: string): string | null => {
    for (const block of xml.matchAll(/<service>([\s\S]*?)<\/service>/g)) {
      if (xmlTag(block[1] ?? '', 'serviceType')?.includes(serviceType)) {
        const control = xmlTag(block[1] ?? '', 'controlURL');
        if (control) {
          try {
            return new URL(control, baseUrl).toString();
          } catch {
            return control;
          }
        }
      }
    }
    return null;
  };
  return {
    friendlyName: xmlTag(xml, 'friendlyName'),
    manufacturer: xmlTag(xml, 'manufacturer'),
    modelName: xmlTag(xml, 'modelName'),
    deviceType: xmlTag(xml, 'deviceType'),
    contentDirectoryControlUrl: serviceControl('ContentDirectory'),
    avTransportControlUrl: serviceControl('AVTransport'),
    renderingControlUrl: serviceControl('RenderingControl'),
    connectionManagerControlUrl: serviceControl('ConnectionManager'),
  };
}
