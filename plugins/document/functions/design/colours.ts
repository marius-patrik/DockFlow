import type { ThemeColours } from '@dockflow/lib/document-types';

export const colours = (
  text: string,
  background: string,
  accents: [string, string, string, string, string, string],
  hyperlink = '#0563c1',
  followedHyperlink = '#954f72',
): ThemeColours => ({
  text,
  background,
  accent1: accents[0],
  accent2: accents[1],
  accent3: accents[2],
  accent4: accents[3],
  accent5: accents[4],
  accent6: accents[5],
  hyperlink,
  followedHyperlink,
});
