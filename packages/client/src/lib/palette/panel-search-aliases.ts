/**
 * Panel search synonyms for the command palette (UX §2): the words
 * people type for a panel whose title says something else ("files"
 * for Explorer, "settings" for Preferences, "chat" for Agent).
 * Appended to the ranking haystack only; the visible label stays the
 * panel title. EN/CS/SK terms, diacritics-insensitive via fuzzyScore.
 */
const PANEL_SEARCH_ALIASES: Record<string, string> = {
  files: 'files folder explorer pruzkumnik soubory subory',
  git: 'git status source control commit zmeny',
  github: 'github repository repo pull request issues',
  flow: 'diagram flowchart graph schema',
  data: 'database sql table databaze databaza tabulka',
  agent: 'chat agent ai conversation konverzace konverzacia',
  browser: 'browser web site prohlizec prehliadac',
  keychain: 'keychain passwords vault hesla trezor',
  document: 'document doc word dokument',
  code: 'code editor monaco programming kod programovani programovanie',
  image: 'image photo picture obrazek obrazok fotka',
  slide: 'slide presentation prezentace prezentacia',
  sheet: 'sheet spreadsheet table tabulka excel',
  illustrator: 'illustrator vector drawing kresleni kreslenie',
  terminal: 'terminal shell console konzole konzola prikazovy radek',
  problems: 'problems errors warnings chyby',
  remote: 'remote ssh host server vzdaleny',
  blender: 'blender 3d model mesh sculpt render',
  kicad: 'kicad pcb schematic board electronics',
  cad: 'cad drawing sketch constraint parametric',
  music: 'music songs hudba pisnicky pesnicky',
  video: 'video film watch',
  // One Settings app: Appearance and Layout editor words find it too.
  settings:
    'settings preferences options nastaveni nastavenia predvolby appearance theme dark light vzhled motiv tema layout editor shell rozlozeni rozlozenie',
};

export function panelSearchAliases(panelId: string): string {
  return PANEL_SEARCH_ALIASES[panelId] ?? '';
}
