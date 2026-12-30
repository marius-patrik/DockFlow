export function soapActionHeader(serviceType: string, action: string): string {
  return `"${serviceType}#${action}"`;
}
