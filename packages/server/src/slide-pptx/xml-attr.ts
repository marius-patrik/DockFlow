export const xmlAttr = (xml: string, name: string) =>
  xml.match(new RegExp(`${name}="([^"]*)"`))?.[1];
