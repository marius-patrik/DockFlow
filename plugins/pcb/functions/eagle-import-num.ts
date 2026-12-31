import type { XmlNode } from './eagle-import';

export const num = (node: XmlNode, attr: string, fallback = 0): number => {
  const value = Number(node.attrs[attr]);
  return Number.isFinite(value) ? value : fallback;
};
