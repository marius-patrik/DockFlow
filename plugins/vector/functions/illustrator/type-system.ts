export interface AreaLine {
  text: string;
  x: number;
  y: number; // baseline
  width: number;
  available: number;
  hyphenated: boolean;
  paragraphIndex: number;
  lastOfParagraph: boolean;
}

// --- Type area rows/columns ---------------------------------------------------
export interface TypeAreaCell {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
}

// --- Paragraph composer (optimum-fit DP) vs single-line (greedy) -------------
export interface ComposedLine {
  text: string;
  width: number;
  slack: number;
  hyphenated: boolean;
}

export type SelectionGranularity = 'character' | 'word' | 'line' | 'paragraph' | 'story';

// --- Spellcheck / fonts ----------------------------------------------------------
export const DICTIONARIES: Record<string, string[]> = {
  en: 'the of and a to in is you that it he was for on are as with his they i at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part design type text font colour color print page document vector illustrator headline paragraph character story'.split(
    ' ',
  ),
  cs: 'a v se na je to že s z do i o po za ale jako k od pro tak si by u ke byl jsou ve jeho její toto ten ta ty když už co jen také být má být dobrý den'.split(
    ' ',
  ),
  sk: 'a v sa na je to že s z do i o po za ale ako k od pre tak si by u ku bol sú vo jeho jej toto ten tá tie keď už čo len tiež byť má dobrý deň'.split(
    ' ',
  ),
};

export interface SpellIssue {
  word: string;
  start: number;
  end: number;
  suggestions: string[];
}

export interface FontStatus {
  family: string;
  installed: boolean;
  substitute?: string;
  colourFont: boolean; // COLR/CPAL or SVG-in-OpenType by family-name heuristic + caller flags
  emoji: boolean;
}

export const COLOUR_FONT_HINTS = [
  'color',
  'colour',
  'colr',
  'twemoji',
  'noto color emoji',
  'apple color emoji',
  'segoe ui emoji',
];

// --- OpenType sets / variable instances / CJK -----------------------------------
export const STYLISTIC_SETS: { tag: string; name: string }[] = Array.from(
  { length: 20 },
  (_, i) => ({
    tag: `ss${String(i + 1).padStart(2, '0')}`,
    name: `Stylistic Set ${i + 1}`,
  }),
);

export interface NamedInstance {
  name: string;
  coordinates: Record<string, number>;
}
