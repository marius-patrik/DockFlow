/**
 * Image accessibility, internationalisation & file formats (§25/§26) — pure logic.
 *
 * §25: keyboard-operation catalogue, screen-reader descriptions (document +
 * layer alt text), WCAG contrast checking + high-contrast palette, scalable
 * UI / cursor / reduced-motion preferences, EN/CS/SK localisation helpers
 * (Intl number/date, diacritics-safe tool names + rich tooltips), RTL
 * mirroring plan.
 * §26: the format registry (read/write/status per format incl. presets),
 * magic-byte detection, real codecs for the formats sharp/ag-psd do not
 * cover (BMP, TGA incl. RLE, PBM/PGM/PPM/PAM, ICO, WBMP, ACO/ASE swatches,
 * .cube LUT), PSD/PSB fidelity reporting and clipboard/drag-drop payload
 * planning. No I/O here; the server renders/persists.
 */

export type ImageLocale = 'en' | 'cs' | 'sk';
export const IMAGE_LOCALES: ImageLocale[] = ['en', 'cs', 'sk'];
const intlLocale = (l: ImageLocale) => (l === 'en' ? 'en-GB' : l === 'cs' ? 'cs-CZ' : 'sk-SK');

/* ---------------- §25 accessibility preferences ---------------- */

export interface AccessibilityPrefs {
  highContrast: boolean;
  uiFontScale: number; // 0.8..2
  panelTextScale: number; // 0.8..2
  cursorSize: 'normal' | 'large' | 'extra-large';
  preciseCursor: boolean;
  reducedMotion: 'system' | 'on' | 'off';
  focusRingWidth: number; // 1..4 px
  announceLayerChanges: boolean;
  announceToolChanges: boolean;
  keyboardOnlyHints: boolean;
  colourBlindProof: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';
  locale: ImageLocale;
  rtlMirroring: boolean;
  textDirection: 'ltr' | 'rtl';
}

export const DEFAULT_ACCESSIBILITY: AccessibilityPrefs = {
  highContrast: false,
  uiFontScale: 1,
  panelTextScale: 1,
  cursorSize: 'normal',
  preciseCursor: false,
  reducedMotion: 'system',
  focusRingWidth: 2,
  announceLayerChanges: true,
  announceToolChanges: true,
  keyboardOnlyHints: false,
  colourBlindProof: 'none',
  locale: 'en',
  rtlMirroring: false,
  textDirection: 'ltr',
};

const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, n));
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

export function normalizeAccessibility(input: unknown): AccessibilityPrefs {
  const o = (input && typeof input === 'object' ? input : {}) as Partial<AccessibilityPrefs>;
  const d = DEFAULT_ACCESSIBILITY;
  return {
    highContrast: o.highContrast === true,
    uiFontScale: clamp(o.uiFontScale, 0.8, 2, d.uiFontScale),
    panelTextScale: clamp(o.panelTextScale, 0.8, 2, d.panelTextScale),
    cursorSize: oneOf(o.cursorSize, ['normal', 'large', 'extra-large'], d.cursorSize),
    preciseCursor: o.preciseCursor === true,
    reducedMotion: oneOf(o.reducedMotion, ['system', 'on', 'off'], d.reducedMotion),
    focusRingWidth: Math.round(clamp(o.focusRingWidth, 1, 4, d.focusRingWidth)),
    announceLayerChanges: o.announceLayerChanges !== false,
    announceToolChanges: o.announceToolChanges !== false,
    keyboardOnlyHints: o.keyboardOnlyHints === true,
    colourBlindProof: oneOf(
      o.colourBlindProof,
      ['none', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'],
      d.colourBlindProof,
    ),
    locale: oneOf(o.locale, IMAGE_LOCALES, d.locale),
    rtlMirroring: o.rtlMirroring === true,
    textDirection: oneOf(o.textDirection, ['ltr', 'rtl'], d.textDirection),
  };
}

/** Effective reduced-motion given the OS setting. */
export function effectiveReducedMotion(prefs: AccessibilityPrefs, osPrefersReduced: boolean) {
  return prefs.reducedMotion === 'on' || (prefs.reducedMotion === 'system' && osPrefersReduced);
}

/** Cursor diameter in px for painting cursors at each size option. */
export const cursorDiameterPx = (size: AccessibilityPrefs['cursorSize']) =>
  size === 'extra-large' ? 48 : size === 'large' ? 32 : 16;

/* ---------------- keyboard catalogue ---------------- */

export interface KeyboardCommand {
  id: string;
  keys: string;
  group: 'tools' | 'file' | 'layers' | 'selection' | 'view' | 'painting' | 'type' | 'panels';
  label: Record<ImageLocale, string>;
}

const L = (en: string, cs: string, sk: string): Record<ImageLocale, string> => ({ en, cs, sk });

export const KEYBOARD_COMMANDS: KeyboardCommand[] = [
  {
    id: 'tool.move',
    keys: 'V',
    group: 'tools',
    label: L('Move tool', 'Nástroj Přesun', 'Nástroj Presun'),
  },
  {
    id: 'tool.marquee',
    keys: 'M',
    group: 'tools',
    label: L('Marquee tool', 'Nástroj Výběr obdélníkem', 'Nástroj Výber obdĺžnikom'),
  },
  {
    id: 'tool.lasso',
    keys: 'L',
    group: 'tools',
    label: L('Lasso tool', 'Nástroj Laso', 'Nástroj Laso'),
  },
  {
    id: 'tool.wand',
    keys: 'W',
    group: 'tools',
    label: L(
      'Object / quick / magic selection',
      'Výběr objektu / rychlý / kouzelný',
      'Výber objektu / rýchly / čarovný',
    ),
  },
  {
    id: 'tool.crop',
    keys: 'C',
    group: 'tools',
    label: L('Crop tool', 'Nástroj Oříznutí', 'Nástroj Orezať'),
  },
  {
    id: 'tool.eyedropper',
    keys: 'I',
    group: 'tools',
    label: L('Eyedropper', 'Kapátko', 'Kvapkadlo'),
  },
  {
    id: 'tool.healing',
    keys: 'J',
    group: 'tools',
    label: L('Healing brush', 'Retušovací štětec', 'Retušovací štetec'),
  },
  {
    id: 'tool.brush',
    keys: 'B',
    group: 'tools',
    label: L('Brush tool', 'Nástroj Štětec', 'Nástroj Štetec'),
  },
  {
    id: 'tool.clone',
    keys: 'S',
    group: 'tools',
    label: L('Clone stamp', 'Klonovací razítko', 'Klonovacie razítko'),
  },
  {
    id: 'tool.historyBrush',
    keys: 'Y',
    group: 'tools',
    label: L('History brush', 'Štětec historie', 'Štetec histórie'),
  },
  { id: 'tool.eraser', keys: 'E', group: 'tools', label: L('Eraser', 'Guma', 'Guma') },
  {
    id: 'tool.gradient',
    keys: 'G',
    group: 'tools',
    label: L('Gradient / paint bucket', 'Přechod / plechovka barvy', 'Prechod / plechovka farby'),
  },
  {
    id: 'tool.dodge',
    keys: 'O',
    group: 'tools',
    label: L(
      'Dodge / burn / sponge',
      'Zesvětlení / ztmavení / houba',
      'Zosvetlenie / stmavenie / špongia',
    ),
  },
  { id: 'tool.pen', keys: 'P', group: 'tools', label: L('Pen tool', 'Pero', 'Pero') },
  { id: 'tool.type', keys: 'T', group: 'tools', label: L('Type tool', 'Text', 'Text') },
  {
    id: 'tool.pathSelect',
    keys: 'A',
    group: 'tools',
    label: L('Path selection', 'Výběr cesty', 'Výber cesty'),
  },
  {
    id: 'tool.shape',
    keys: 'U',
    group: 'tools',
    label: L('Shape tool', 'Nástroj Tvar', 'Nástroj Tvar'),
  },
  { id: 'tool.hand', keys: 'H', group: 'tools', label: L('Hand tool', 'Ruka', 'Ruka') },
  {
    id: 'tool.rotateView',
    keys: 'R',
    group: 'tools',
    label: L('Rotate view', 'Otočení zobrazení', 'Otočenie zobrazenia'),
  },
  { id: 'tool.zoom', keys: 'Z', group: 'tools', label: L('Zoom tool', 'Lupa', 'Lupa') },
  {
    id: 'colour.default',
    keys: 'D',
    group: 'painting',
    label: L(
      'Default foreground/background',
      'Výchozí barvy popředí/pozadí',
      'Predvolené farby popredia/pozadia',
    ),
  },
  {
    id: 'colour.swap',
    keys: 'X',
    group: 'painting',
    label: L(
      'Swap foreground/background',
      'Prohodit barvy popředí/pozadí',
      'Prehodiť farby popredia/pozadia',
    ),
  },
  {
    id: 'view.quickMask',
    keys: 'Q',
    group: 'view',
    label: L('Quick mask', 'Rychlá maska', 'Rýchla maska'),
  },
  {
    id: 'view.screenMode',
    keys: 'F',
    group: 'view',
    label: L('Screen mode cycle', 'Režim obrazovky', 'Režim obrazovky'),
  },
  {
    id: 'tool.cycleGroup',
    keys: 'Shift+letter',
    group: 'tools',
    label: L('Cycle tool group', 'Procházet skupinu nástrojů', 'Prechádzať skupinu nástrojov'),
  },
  {
    id: 'file.new',
    keys: 'Mod+N',
    group: 'file',
    label: L('New document', 'Nový dokument', 'Nový dokument'),
  },
  { id: 'file.open', keys: 'Mod+O', group: 'file', label: L('Open', 'Otevřít', 'Otvoriť') },
  { id: 'file.save', keys: 'Mod+S', group: 'file', label: L('Save', 'Uložit', 'Uložiť') },
  {
    id: 'file.saveAs',
    keys: 'Mod+Shift+S',
    group: 'file',
    label: L('Save as', 'Uložit jako', 'Uložiť ako'),
  },
  {
    id: 'file.close',
    keys: 'Mod+W',
    group: 'file',
    label: L('Close document', 'Zavřít dokument', 'Zavrieť dokument'),
  },
  { id: 'edit.undo', keys: 'Mod+Z', group: 'file', label: L('Undo', 'Zpět', 'Späť') },
  { id: 'edit.redo', keys: 'Mod+Shift+Z', group: 'file', label: L('Redo', 'Znovu', 'Znova') },
  {
    id: 'edit.copyMerged',
    keys: 'Mod+Shift+C',
    group: 'file',
    label: L('Copy merged', 'Kopírovat sloučené', 'Kopírovať zlúčené'),
  },
  {
    id: 'edit.pasteInPlace',
    keys: 'Mod+Shift+V',
    group: 'file',
    label: L('Paste in place', 'Vložit na místo', 'Vložiť na miesto'),
  },
  { id: 'edit.fill', keys: 'Shift+F5', group: 'file', label: L('Fill', 'Výplň', 'Výplň') },
  {
    id: 'edit.freeTransform',
    keys: 'Mod+T',
    group: 'file',
    label: L('Free transform', 'Volná transformace', 'Voľná transformácia'),
  },
  {
    id: 'layer.viaCopy',
    keys: 'Mod+J',
    group: 'layers',
    label: L('Layer via copy', 'Vrstva kopírováním', 'Vrstva kopírovaním'),
  },
  {
    id: 'layer.new',
    keys: 'Mod+Shift+N',
    group: 'layers',
    label: L('New layer', 'Nová vrstva', 'Nová vrstva'),
  },
  {
    id: 'layer.group',
    keys: 'Mod+G',
    group: 'layers',
    label: L('Group layers', 'Seskupit vrstvy', 'Zoskupiť vrstvy'),
  },
  {
    id: 'layer.ungroup',
    keys: 'Mod+Shift+G',
    group: 'layers',
    label: L('Ungroup layers', 'Zrušit seskupení', 'Zrušiť zoskupenie'),
  },
  {
    id: 'layer.mergeDown',
    keys: 'Mod+E',
    group: 'layers',
    label: L('Merge down', 'Sloučit dolů', 'Zlúčiť nadol'),
  },
  {
    id: 'layer.mergeVisible',
    keys: 'Mod+Shift+E',
    group: 'layers',
    label: L('Merge visible', 'Sloučit viditelné', 'Zlúčiť viditeľné'),
  },
  {
    id: 'layer.stampVisible',
    keys: 'Mod+Shift+Alt+E',
    group: 'layers',
    label: L('Stamp visible', 'Razítko viditelných', 'Pečiatka viditeľných'),
  },
  {
    id: 'layer.clipping',
    keys: 'Mod+Alt+G',
    group: 'layers',
    label: L('Create/release clipping mask', 'Ořezová maska', 'Orezová maska'),
  },
  {
    id: 'layer.sendBackward',
    keys: 'Mod+[',
    group: 'layers',
    label: L('Send backward', 'Posunout dozadu', 'Posunúť dozadu'),
  },
  {
    id: 'layer.bringForward',
    keys: 'Mod+]',
    group: 'layers',
    label: L('Bring forward', 'Posunout dopředu', 'Posunúť dopredu'),
  },
  {
    id: 'select.all',
    keys: 'Mod+A',
    group: 'selection',
    label: L('Select all', 'Vybrat vše', 'Vybrať všetko'),
  },
  {
    id: 'select.none',
    keys: 'Mod+D',
    group: 'selection',
    label: L('Deselect', 'Zrušit výběr', 'Zrušiť výber'),
  },
  {
    id: 'select.reselect',
    keys: 'Mod+Shift+D',
    group: 'selection',
    label: L('Reselect', 'Znovu vybrat', 'Znova vybrať'),
  },
  {
    id: 'select.inverse',
    keys: 'Mod+Shift+I',
    group: 'selection',
    label: L('Inverse selection', 'Inverzní výběr', 'Inverzný výber'),
  },
  {
    id: 'select.feather',
    keys: 'Mod+Alt+D',
    group: 'selection',
    label: L('Feather selection', 'Prolnutí výběru', 'Prelínanie výberu'),
  },
  {
    id: 'view.fit',
    keys: 'Mod+0',
    group: 'view',
    label: L('Fit on screen', 'Přizpůsobit obrazovce', 'Prispôsobiť obrazovke'),
  },
  {
    id: 'view.actual',
    keys: 'Mod+1',
    group: 'view',
    label: L('100% zoom', 'Zvětšení 100 %', 'Zväčšenie 100 %'),
  },
  {
    id: 'view.rulers',
    keys: 'Mod+R',
    group: 'view',
    label: L('Toggle rulers', 'Pravítka', 'Pravítka'),
  },
  {
    id: 'view.guides',
    keys: 'Mod+;',
    group: 'view',
    label: L('Toggle guides', 'Vodítka', 'Vodidlá'),
  },
  { id: 'view.grid', keys: "Mod+'", group: 'view', label: L('Toggle grid', 'Mřížka', 'Mriežka') },
  {
    id: 'view.extras',
    keys: 'Mod+H',
    group: 'view',
    label: L('Toggle extras', 'Zobrazit/skrýt doplňky', 'Zobraziť/skryť doplnky'),
  },
  {
    id: 'view.proof',
    keys: 'Mod+Y',
    group: 'view',
    label: L('Proof colours', 'Kontrolní náhled barev', 'Kontrolný náhľad farieb'),
  },
  {
    id: 'view.gamut',
    keys: 'Mod+Shift+Y',
    group: 'view',
    label: L('Gamut warning', 'Upozornění na rozsah barev', 'Upozornenie na rozsah farieb'),
  },
  {
    id: 'panels.toggle',
    keys: 'Tab',
    group: 'panels',
    label: L('Toggle panels', 'Zobrazit/skrýt panely', 'Zobraziť/skryť panely'),
  },
  {
    id: 'panels.cycle',
    keys: 'F6',
    group: 'panels',
    label: L('Cycle panel focus', 'Procházet panely', 'Prechádzať panely'),
  },
  {
    id: 'paint.brushSmaller',
    keys: '[',
    group: 'painting',
    label: L('Decrease brush size', 'Zmenšit štětec', 'Zmenšiť štetec'),
  },
  {
    id: 'paint.brushLarger',
    keys: ']',
    group: 'painting',
    label: L('Increase brush size', 'Zvětšit štětec', 'Zväčšiť štetec'),
  },
  {
    id: 'paint.hardness',
    keys: 'Shift+[ / ]',
    group: 'painting',
    label: L('Brush hardness', 'Tvrdost štětce', 'Tvrdosť štetca'),
  },
  {
    id: 'paint.preciseCursor',
    keys: 'CapsLock',
    group: 'painting',
    label: L('Precise cursor', 'Přesný kurzor', 'Presný kurzor'),
  },
  {
    id: 'type.alignLeft',
    keys: 'Mod+Shift+L',
    group: 'type',
    label: L('Align left', 'Zarovnat vlevo', 'Zarovnané vľavo'),
  },
  {
    id: 'type.alignCentre',
    keys: 'Mod+Shift+C',
    group: 'type',
    label: L('Align centre', 'Zarovnat na střed', 'Zarovnané na stred'),
  },
  {
    id: 'type.alignRight',
    keys: 'Mod+Shift+R',
    group: 'type',
    label: L('Align right', 'Zarovnat vpravo', 'Zarovnané vpravo'),
  },
  {
    id: 'type.justify',
    keys: 'Mod+Shift+J',
    group: 'type',
    label: L('Justify', 'Do bloku', 'Do bloku'),
  },
  {
    id: 'nudge',
    keys: 'Arrows / Shift+Arrows',
    group: 'layers',
    label: L('Nudge 1px / 10px', 'Posun o 1 / 10 px', 'Posun o 1 / 10 px'),
  },
];

/** Focus order for full keyboard operation (tools → options → canvas →
 * layers → section panels), cycled with the panel-cycle shortcut. */
export const FOCUS_ORDER = [
  'toolbar',
  'options-bar',
  'canvas',
  'layers-panel',
  'section-panels',
  'status-bar',
] as const;
export function nextFocusRegion(current: string, backwards = false): string {
  const i = (FOCUS_ORDER as readonly string[]).indexOf(current);
  const n = FOCUS_ORDER.length;
  const next = i < 0 ? 0 : (i + (backwards ? -1 : 1) + n) % n;
  return FOCUS_ORDER[next];
}

/* ---------------- screen-reader descriptions ---------------- */

export interface DescribableLayer {
  id: string;
  name: string;
  kind?: string | undefined;
  visible: boolean;
  opacity: number;
  altText?: string | null | undefined;
  locked?: boolean | undefined;
  clipped?: boolean | undefined;
  maskPngBase64?: string | null | undefined;
  groupId?: string | null | undefined;
  styles?: unknown;
  smartFilters?: unknown[] | undefined;
}
export interface DescribableDocument {
  name: string;
  width: number;
  height: number;
  layers: DescribableLayer[];
  altText?: string | null | undefined;
  colorMode?: string | undefined;
  bitDepth?: number | undefined;
}

const KIND_LABEL: Record<string, Record<ImageLocale, string>> = {
  raster: L('raster layer', 'rastrová vrstva', 'rastrová vrstva'),
  adjustment: L('adjustment layer', 'vrstva úprav', 'vrstva úprav'),
  fill: L('fill layer', 'vrstva výplně', 'vrstva výplne'),
  smart: L('smart object', 'chytrý objekt', 'inteligentný objekt'),
  text: L('type layer', 'textová vrstva', 'textová vrstva'),
  shape: L('shape layer', 'vrstva tvaru', 'vrstva tvaru'),
  frame: L('frame layer', 'vrstva rámu', 'vrstva rámu'),
  generative: L('generative layer', 'generativní vrstva', 'generatívna vrstva'),
};

export function describeLayer(layer: DescribableLayer, locale: ImageLocale = 'en'): string {
  const kind = (KIND_LABEL[layer.kind ?? 'raster'] ?? KIND_LABEL.raster)[locale];
  const parts = [`${layer.name}, ${kind}`];
  if (!layer.visible)
    parts.push(locale === 'en' ? 'hidden' : locale === 'cs' ? 'skrytá' : 'skrytá');
  if (layer.opacity < 1) parts.push(`${Math.round(layer.opacity * 100)}%`);
  if (layer.locked)
    parts.push(locale === 'en' ? 'locked' : locale === 'cs' ? 'zamčená' : 'zamknutá');
  if (layer.clipped) parts.push(locale === 'en' ? 'clipped' : 'ořezaná');
  if (layer.maskPngBase64)
    parts.push(
      locale === 'en' ? 'with layer mask' : locale === 'cs' ? 's maskou vrstvy' : 's maskou vrstvy',
    );
  if (layer.altText?.trim()) parts.push(layer.altText.trim());
  return parts.join(', ');
}

export function describeDocument(doc: DescribableDocument, locale: ImageLocale = 'en'): string {
  const visible = doc.layers.filter((l) => l.visible).length;
  const base =
    locale === 'en'
      ? `${doc.name}, ${doc.width} by ${doc.height} pixels, ${doc.layers.length} layers, ${visible} visible`
      : locale === 'cs'
        ? `${doc.name}, ${doc.width} × ${doc.height} pixelů, vrstev: ${doc.layers.length}, viditelných: ${visible}`
        : `${doc.name}, ${doc.width} × ${doc.height} pixelov, vrstiev: ${doc.layers.length}, viditeľných: ${visible}`;
  const mode = doc.colorMode
    ? `, ${doc.colorMode}${doc.bitDepth ? ` ${doc.bitDepth}-bit` : ''}`
    : '';
  const alt = doc.altText?.trim() ? `. ${doc.altText.trim()}` : '';
  return `${base}${mode}${alt}`;
}

/** Announcement text for a layer-list change (aria-live). */
export function layerAnnouncement(
  action: 'selected' | 'added' | 'deleted' | 'renamed' | 'visibility',
  layer: DescribableLayer,
  locale: ImageLocale = 'en',
): string {
  const verb: Record<typeof action, Record<ImageLocale, string>> = {
    selected: L('Selected', 'Vybrána', 'Vybraná'),
    added: L('Added', 'Přidána', 'Pridaná'),
    deleted: L('Deleted', 'Smazána', 'Zmazaná'),
    renamed: L('Renamed', 'Přejmenována', 'Premenovaná'),
    visibility: L('Visibility changed', 'Viditelnost změněna', 'Viditeľnosť zmenená'),
  };
  return `${verb[action][locale]}: ${describeLayer(layer, locale)}`;
}

/* ---------------- contrast ---------------- */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}
const channelLuminance = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export function relativeLuminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
export function contrastGrade(ratio: number) {
  return {
    ratio: Math.round(ratio * 100) / 100,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
    aaaLarge: ratio >= 4.5,
    uiComponents: ratio >= 3,
  };
}
export const hexToRgb = (hex: string): Rgb | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

/** High-contrast UI palette (all pairs ≥ 7:1 on their background). */
export const HIGH_CONTRAST_PALETTE = {
  background: '#000000',
  surface: '#0a0a0a',
  text: '#ffffff',
  mutedText: '#e8e8e8',
  accent: '#ffff00',
  accentText: '#000000',
  focusRing: '#00ffff',
  danger: '#ff6b6b',
  success: '#7dff8a',
  border: '#ffffff',
} as const;

/* ---------------- i18n helpers ---------------- */

export function formatLocaleNumber(value: number, locale: ImageLocale, fractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
export function formatLocaleDate(iso: string, locale: ImageLocale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}
export function formatLocaleBytes(bytes: number, locale: ImageLocale): string {
  const units = ['B', 'kB', 'MB', 'GB'];
  let v = bytes;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${formatLocaleNumber(v, locale, u === 0 ? 0 : 1)} ${units[u]}`;
}

/** CS/SK diacritics sample used to verify type-tool font fallback. */
export const DIACRITICS_SAMPLE =
  'Příliš žluťoučký kůň úpěl ďábelské ódy — Ľubomír Ŕa Ňu Ťa Ďa Ää Ôô';
export const hasDiacritics = (text: string) =>
  [...text].some((ch) => (ch.codePointAt(0) ?? 0) > 127);

/** Rich tooltips for the main tools, localised with a stated fallback. */
export const TOOL_TOOLTIPS: Record<string, Record<ImageLocale, string>> = {
  brush: L(
    'Brush (B) — paint with the foreground colour',
    'Štětec (B) — malování barvou popředí',
    'Štetec (B) — maľovanie farbou popredia',
  ),
  eraser: L(
    'Eraser (E) — erase to transparency or background',
    'Guma (E) — mazání do průhlednosti',
    'Guma (E) — mazanie do priehľadnosti',
  ),
  crop: L(
    'Crop (C) — trim the canvas',
    'Oříznutí (C) — oříznout plátno',
    'Orezať (C) — orezať plátno',
  ),
  type: L(
    'Type (T) — add editable text',
    'Text (T) — přidat upravitelný text',
    'Text (T) — pridať upraviteľný text',
  ),
  eyedropper: L(
    'Eyedropper (I) — sample a colour',
    'Kapátko (I) — vzorkovat barvu',
    'Kvapkadlo (I) — vzorkovať farbu',
  ),
  move: L(
    'Move (V) — move the active layer',
    'Přesun (V) — přesunout aktivní vrstvu',
    'Presun (V) — presunúť aktívnu vrstvu',
  ),
};
export function toolTooltip(
  tool: string,
  locale: ImageLocale,
): { text: string; fallback: boolean } {
  const entry = TOOL_TOOLTIPS[tool];
  if (!entry) return { text: tool, fallback: true };
  return { text: entry[locale] ?? entry.en, fallback: !entry[locale] };
}

/** RTL mirroring plan: which chrome regions flip, which never do. */
export function rtlPlan(enabled: boolean) {
  return {
    direction: enabled ? ('rtl' as const) : ('ltr' as const),
    mirrored: enabled ? ['toolbar', 'layers-panel', 'options-bar', 'section-panels', 'menus'] : [],
    neverMirrored: ['canvas-pixels', 'rulers-origin', 'colour-wheels', 'timeline-playhead'],
    note: enabled
      ? 'Chrome mirrors; canvas content, ruler origin and media timelines keep physical orientation.'
      : 'Left-to-right chrome; type layers can still be set right-to-left per layer.',
  };
}

/* ---------------- §26 format registry ---------------- */

export type FormatStatus = 'full' | 'partial' | 'status-only' | 'unsupported';
export interface FormatEntry {
  id: string;
  extensions: string[];
  name: string;
  read: FormatStatus;
  write: FormatStatus;
  notes: string;
}
const F = (
  id: string,
  extensions: string[],
  name: string,
  read: FormatStatus,
  write: FormatStatus,
  notes: string,
): FormatEntry => ({ id, extensions, name, read, write, notes });

export const FORMAT_REGISTRY: FormatEntry[] = [
  F(
    'psd',
    ['psd'],
    'Photoshop PSD',
    'partial',
    'partial',
    'Layers/masks/clipping/styles via ag-psd; adjustment/fill/type/shape parameters stored in document, composite maximise-compatibility image written.',
  ),
  F(
    'psb',
    ['psb'],
    'Photoshop PSB (large document)',
    'status-only',
    'status-only',
    'Documents over 30,000 px either side need PSB; surfaced by the fidelity report. ag-psd PSB write pending.',
  ),
  F(
    'tiff',
    ['tif', 'tiff'],
    'TIFF',
    'partial',
    'partial',
    'Flattened 8-bit + alpha via sharp; layered/CMYK/Lab/16-32-bit/spot and compression choice remain.',
  ),
  F(
    'png',
    ['png'],
    'PNG',
    'full',
    'full',
    '8-bit RGBA + transparency; content-credentials iTXt embed/verify (slice 8). 16-bit/interlace/ICC chunk editing remain.',
  ),
  F(
    'jpeg',
    ['jpg', 'jpeg'],
    'JPEG',
    'full',
    'full',
    'Quality + progressive via sharp; CMYK JPEG and EXIF/XMP editing remain.',
  ),
  F('webp', ['webp'], 'WebP', 'full', 'full', 'Lossy/lossless + alpha via sharp.'),
  F('avif', ['avif'], 'AVIF', 'full', 'full', 'Via sharp/libvips; HDR gain-map remains.'),
  F(
    'heic',
    ['heic', 'heif'],
    'HEIC/HEIF',
    'status-only',
    'unsupported',
    'Depends on libvips HEIF support in the host build; reported, never faked.',
  ),
  F(
    'jxl',
    ['jxl'],
    'JPEG XL',
    'status-only',
    'unsupported',
    'Depends on libvips JXL support in the host build; reported, never faked.',
  ),
  F(
    'gif',
    ['gif'],
    'GIF',
    'full',
    'full',
    'Indexed + transparency + animation frames/delays/disposal (slice 10).',
  ),
  F(
    'pdf',
    ['pdf'],
    'PDF',
    'partial',
    'partial',
    'Print PDF with marks + output intent (slice 5); rasterise-on-open and layered Photoshop PDF remain.',
  ),
  F(
    'svg',
    ['svg'],
    'SVG',
    'partial',
    'partial',
    'Shape layers export; placed SVG as smart object via Vector engine.',
  ),
  F(
    'eps',
    ['eps'],
    'EPS',
    'status-only',
    'partial',
    'Vector EPS export exists in Vector panel; raster EPS preview/encoding/halftone remain.',
  ),
  F(
    'dcs',
    ['eps'],
    'DCS 1.0/2.0',
    'unsupported',
    'unsupported',
    'Separation EPS not implemented; use CMYK separations export instead.',
  ),
  F(
    'exr',
    ['exr'],
    'OpenEXR',
    'status-only',
    'status-only',
    'Half/float channels need a decoder dependency decision.',
  ),
  F(
    'hdr',
    ['hdr'],
    'Radiance HDR',
    'status-only',
    'status-only',
    'RGBE codec pending; HDR merge output is tone-mapped (slice 7).',
  ),
  F(
    'cineon',
    ['cin', 'dpx'],
    'Cineon/DPX',
    'unsupported',
    'unsupported',
    'Film-scan formats not implemented.',
  ),
  F(
    'jp2',
    ['jp2', 'j2k'],
    'JPEG 2000',
    'unsupported',
    'unsupported',
    'No codec in the current stack.',
  ),
  F(
    'raw',
    ['dng', 'cr2', 'nef', 'arw', 'orf', 'rw2'],
    'Camera RAW / DNG',
    'partial',
    'status-only',
    'DNG/TIFF open + XMP sidecars (slice 7); proprietary demosaicing and DNG write await decoder decision.',
  ),
  F(
    'bmp',
    ['bmp'],
    'BMP',
    'full',
    'full',
    '24/32-bit BI_RGB codec in this slice, alpha preserved at 32-bit.',
  ),
  F(
    'tga',
    ['tga'],
    'Targa',
    'full',
    'full',
    'Uncompressed + RLE true-colour/greyscale with alpha in this slice.',
  ),
  F(
    'ico',
    ['ico'],
    'ICO',
    'full',
    'full',
    'PNG-embedded icon write + read in this slice; BMP-embedded legacy icons read as status.',
  ),
  F(
    'pcx',
    ['pcx'],
    'PCX',
    'partial',
    'status-only',
    'Detected + header parsed; pixel decode pending.',
  ),
  F(
    'pnm',
    ['pbm', 'pgm', 'ppm', 'pam'],
    'Netpbm PBM/PGM/PPM/PAM',
    'full',
    'full',
    'Binary + ASCII variants with alpha (PAM) in this slice.',
  ),
  F(
    'sgi',
    ['sgi', 'rgb'],
    'SGI RGB',
    'status-only',
    'unsupported',
    'Detected; RLE decode pending.',
  ),
  F('iff', ['iff', 'lbm'], 'IFF ILBM', 'status-only', 'unsupported', 'Detected; decode pending.'),
  F('wbmp', ['wbmp'], 'WBMP', 'full', 'full', '1-bit wireless bitmap codec in this slice.'),
  F(
    'dicom',
    ['dcm'],
    'DICOM',
    'partial',
    'status-only',
    'Window/level display transform (slice 9); 16-bit file decode remains.',
  ),
  F(
    'fits',
    ['fits', 'fit'],
    'FITS',
    'partial',
    'status-only',
    'Stretch display transforms (slice 9); file decode remains.',
  ),
  F(
    'abr',
    ['abr'],
    'Brush presets (.abr)',
    'status-only',
    'status-only',
    'Brush library is Dockflow-native; Adobe binary .abr pending.',
  ),
  F(
    'asl',
    ['asl'],
    'Layer styles (.asl)',
    'status-only',
    'partial',
    'Styles round-trip inside PSD/document; standalone .asl pending.',
  ),
  F(
    'aco',
    ['aco'],
    'Swatches (.aco)',
    'full',
    'full',
    'Version 1 + 2 RGB swatches with names in this slice.',
  ),
  F(
    'ase',
    ['ase'],
    'Swatch exchange (.ase)',
    'full',
    'full',
    'RGB colour blocks + groups in this slice.',
  ),
  F(
    'grd',
    ['grd'],
    'Gradients (.grd)',
    'status-only',
    'status-only',
    'Gradient presets are Dockflow-native; Adobe binary .grd pending.',
  ),
  F(
    'pat',
    ['pat'],
    'Patterns (.pat)',
    'status-only',
    'status-only',
    'Pattern fill from layers; standalone .pat pending.',
  ),
  F(
    'atn',
    ['atn'],
    'Actions (.atn)',
    'partial',
    'partial',
    'Dockflow container round-trip (slice 11); Adobe binary .atn pending.',
  ),
  F(
    'tpl',
    ['tpl'],
    'Tool presets (.tpl)',
    'status-only',
    'status-only',
    'Tool options persist per tool; standalone .tpl pending.',
  ),
  F(
    'csh',
    ['csh'],
    'Custom shapes (.csh)',
    'status-only',
    'status-only',
    'Shape layers + paths native; standalone .csh pending.',
  ),
  F(
    'kys',
    ['kys'],
    'Keyboard shortcuts (.kys)',
    'full',
    'full',
    'Shortcut-set export/import round-trip (slice 12).',
  ),
  F(
    'xmp',
    ['xmp'],
    'Camera Raw presets (.xmp)',
    'full',
    'full',
    'Sidecar export/import (slice 7).',
  ),
  F(
    'cube',
    ['cube'],
    'Colour lookup (.cube)',
    'full',
    'full',
    '3D LUT parse/serialise/apply in this slice.',
  ),
  F(
    'icc',
    ['icc', 'icm'],
    'ICC profiles',
    'status-only',
    'status-only',
    'Working spaces are matrix profiles (slice 5); binary ICC pending.',
  ),
];

export const formatById = (id: string) => FORMAT_REGISTRY.find((f) => f.id === id) ?? null;
export function formatByExtension(ext: string): FormatEntry | null {
  const e = ext.toLowerCase().replace(/^\./, '');
  return FORMAT_REGISTRY.find((f) => f.extensions.includes(e)) ?? null;
}

/** Magic-byte detection; returns registry id or null. */
export function detectFormat(bytes: Uint8Array): string | null {
  const has = (offset: number, sig: number[]) => sig.every((b, i) => bytes[offset + i] === b);
  const ascii = (offset: number, text: string) =>
    [...text].every((c, i) => bytes[offset + i] === c.charCodeAt(0));
  if (ascii(0, '8BPS')) return bytes[4] === 2 ? 'psb' : 'psd';
  if (has(0, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (has(0, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (ascii(0, 'GIF8')) return 'gif';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'webp';
  if (ascii(4, 'ftyp') && (ascii(8, 'avif') || ascii(8, 'avis'))) return 'avif';
  if (ascii(4, 'ftyp') && (ascii(8, 'heic') || ascii(8, 'heix') || ascii(8, 'mif1'))) return 'heic';
  if (has(0, [0xff, 0x0a]) || ascii(0, '\x00\x00\x00\x0cJXL ')) return 'jxl';
  if (ascii(0, 'II*\x00') || ascii(0, 'MM\x00*')) return 'tiff';
  if (ascii(0, '%PDF')) return 'pdf';
  if (ascii(0, 'BM')) return 'bmp';
  if (has(0, [0x00, 0x00, 0x01, 0x00])) return 'ico';
  if (
    ascii(0, 'P1') ||
    ascii(0, 'P2') ||
    ascii(0, 'P3') ||
    ascii(0, 'P4') ||
    ascii(0, 'P5') ||
    ascii(0, 'P6') ||
    ascii(0, 'P7')
  )
    return 'pnm';
  if (has(0, [0x0a]) && [0, 2, 3, 5].includes(bytes[1])) return 'pcx';
  if (has(0, [0x01, 0xda])) return 'sgi';
  if (ascii(0, 'FORM')) return 'iff';
  if (ascii(128, 'DICM')) return 'dicom';
  if (ascii(0, 'SIMPLE  =')) return 'fits';
  if (has(0, [0x76, 0x2f, 0x31, 0x01])) return 'exr';
  if (ascii(0, '#?RADIANCE') || ascii(0, '#?RGBE')) return 'hdr';
  if (ascii(0, 'ASEF')) return 'ase';
  const head = new TextDecoder().decode(bytes.slice(0, 512)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'svg';
  if (head.startsWith('%!PS')) return 'eps';
  if (/^TITLE\b/m.test(head) || /^LUT_3D_SIZE\b/m.test(head)) return 'cube';
  return null;
}

/* ---------------- pixel codecs (RGBA in/out) ---------------- */

export interface RawImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export function encodeBmp(img: RawImage, withAlpha = true): Uint8Array {
  const bpp = withAlpha ? 32 : 24;
  const rowBytes = Math.ceil((img.width * bpp) / 32) * 4;
  const pixelBytes = rowBytes * img.height;
  const out = new Uint8Array(54 + pixelBytes);
  const v = new DataView(out.buffer);
  out.set([0x42, 0x4d], 0);
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, img.width, true);
  v.setInt32(22, img.height, true); // bottom-up
  v.setUint16(26, 1, true);
  v.setUint16(28, bpp, true);
  v.setUint32(34, pixelBytes, true);
  const bytesPerPx = bpp / 8;
  for (let y = 0; y < img.height; y++) {
    const srcY = img.height - 1 - y;
    for (let x = 0; x < img.width; x++) {
      const s = (srcY * img.width + x) * 4;
      const d = 54 + y * rowBytes + x * bytesPerPx;
      out[d] = img.data[s + 2];
      out[d + 1] = img.data[s + 1];
      out[d + 2] = img.data[s];
      if (withAlpha) out[d + 3] = img.data[s + 3];
    }
  }
  return out;
}

export function decodeBmp(bytes: Uint8Array): RawImage {
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) throw new Error('Not a BMP file');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = v.getUint32(10, true);
  const width = v.getInt32(18, true);
  const rawHeight = v.getInt32(22, true);
  const bpp = v.getUint16(28, true);
  const compression = v.getUint32(30, true);
  if (compression !== 0 || (bpp !== 24 && bpp !== 32)) {
    throw new Error(`Unsupported BMP (bpp ${bpp}, compression ${compression})`);
  }
  const height = Math.abs(rawHeight);
  const topDown = rawHeight < 0;
  const rowBytes = Math.ceil((width * bpp) / 32) * 4;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const srcY = topDown ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const s = offset + srcY * rowBytes + x * (bpp / 8);
      const d = (y * width + x) * 4;
      data[d] = bytes[s + 2];
      data[d + 1] = bytes[s + 1];
      data[d + 2] = bytes[s];
      data[d + 3] = bpp === 32 ? bytes[s + 3] : 255;
    }
  }
  return { width, height, data };
}

export function encodeTga(img: RawImage, rle = true): Uint8Array {
  const header = new Uint8Array(18);
  header[2] = rle ? 10 : 2;
  const hv = new DataView(header.buffer);
  hv.setUint16(12, img.width, true);
  hv.setUint16(14, img.height, true);
  header[16] = 32;
  header[17] = 0x28; // top-left origin + 8 alpha bits
  const px = (i: number) => [img.data[i + 2], img.data[i + 1], img.data[i], img.data[i + 3]];
  const body: number[] = [];
  const total = img.width * img.height;
  if (!rle) {
    for (let i = 0; i < total; i++) body.push(...px(i * 4));
  } else {
    let i = 0;
    while (i < total) {
      const same = (a: number, b: number) =>
        img.data[a * 4] === img.data[b * 4] &&
        img.data[a * 4 + 1] === img.data[b * 4 + 1] &&
        img.data[a * 4 + 2] === img.data[b * 4 + 2] &&
        img.data[a * 4 + 3] === img.data[b * 4 + 3];
      let run = 1;
      while (i + run < total && run < 128 && same(i, i + run)) run++;
      if (run > 1) {
        body.push(0x80 | (run - 1), ...px(i * 4));
        i += run;
      } else {
        let raw = 1;
        while (i + raw < total && raw < 128 && !(i + raw + 1 < total && same(i + raw, i + raw + 1)))
          raw++;
        body.push(raw - 1);
        for (let k = 0; k < raw; k++) body.push(...px((i + k) * 4));
        i += raw;
      }
    }
  }
  const out = new Uint8Array(18 + body.length);
  out.set(header, 0);
  out.set(body, 18);
  return out;
}

export function decodeTga(bytes: Uint8Array): RawImage {
  const idLength = bytes[0];
  const colourMapType = bytes[1];
  const imageType = bytes[2];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = v.getUint16(12, true);
  const height = v.getUint16(14, true);
  const bpp = bytes[16];
  const descriptor = bytes[17];
  if (colourMapType !== 0 || ![2, 3, 10, 11].includes(imageType) || ![8, 24, 32].includes(bpp)) {
    throw new Error(`Unsupported TGA (type ${imageType}, bpp ${bpp}, colour map ${colourMapType})`);
  }
  const bytesPerPx = bpp / 8;
  let pos = 18 + idLength;
  const total = width * height;
  const pixels = new Uint8Array(total * 4);
  const readPx = (at: number, into: number) => {
    if (bpp === 8) {
      pixels[into] = pixels[into + 1] = pixels[into + 2] = bytes[at];
      pixels[into + 3] = 255;
    } else {
      pixels[into] = bytes[at + 2];
      pixels[into + 1] = bytes[at + 1];
      pixels[into + 2] = bytes[at];
      pixels[into + 3] = bpp === 32 ? bytes[at + 3] : 255;
    }
  };
  if (imageType === 2 || imageType === 3) {
    for (let i = 0; i < total; i++) readPx(pos + i * bytesPerPx, i * 4);
  } else {
    let i = 0;
    while (i < total) {
      const packet = bytes[pos++];
      const count = (packet & 0x7f) + 1;
      if (packet & 0x80) {
        for (let k = 0; k < count; k++) readPx(pos, (i + k) * 4);
        pos += bytesPerPx;
      } else {
        for (let k = 0; k < count; k++) readPx(pos + k * bytesPerPx, (i + k) * 4);
        pos += count * bytesPerPx;
      }
      i += count;
    }
  }
  const topOrigin = (descriptor & 0x20) !== 0;
  if (topOrigin) return { width, height, data: pixels };
  const data = new Uint8Array(total * 4);
  for (let y = 0; y < height; y++) {
    data.set(
      pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4),
      y * width * 4,
    );
  }
  return { width, height, data };
}

export function encodePnm(img: RawImage, kind: 'ppm' | 'pgm' | 'pbm' | 'pam'): Uint8Array {
  const enc = new TextEncoder();
  if (kind === 'pam') {
    const head = enc.encode(
      `P7\nWIDTH ${img.width}\nHEIGHT ${img.height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`,
    );
    const out = new Uint8Array(head.length + img.data.length);
    out.set(head, 0);
    out.set(img.data, head.length);
    return out;
  }
  if (kind === 'ppm') {
    const head = enc.encode(`P6\n${img.width} ${img.height}\n255\n`);
    const body = new Uint8Array(img.width * img.height * 3);
    for (let i = 0; i < img.width * img.height; i++)
      body.set(img.data.subarray(i * 4, i * 4 + 3), i * 3);
    const out = new Uint8Array(head.length + body.length);
    out.set(head, 0);
    out.set(body, head.length);
    return out;
  }
  if (kind === 'pgm') {
    const head = enc.encode(`P5\n${img.width} ${img.height}\n255\n`);
    const body = new Uint8Array(img.width * img.height);
    for (let i = 0; i < body.length; i++) {
      body[i] = Math.round(
        0.2126 * img.data[i * 4] + 0.7152 * img.data[i * 4 + 1] + 0.0722 * img.data[i * 4 + 2],
      );
    }
    const out = new Uint8Array(head.length + body.length);
    out.set(head, 0);
    out.set(body, head.length);
    return out;
  }
  const head = enc.encode(`P4\n${img.width} ${img.height}\n`);
  const rowBytes = Math.ceil(img.width / 8);
  const body = new Uint8Array(rowBytes * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const lum = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
      if (lum < 128) body[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7); // PBM: 1 = black
    }
  }
  const out = new Uint8Array(head.length + body.length);
  out.set(head, 0);
  out.set(body, head.length);
  return out;
}

export function decodePnm(bytes: Uint8Array): RawImage {
  const text = new TextDecoder('latin1').decode(bytes);
  const magic = text.slice(0, 2);
  if (magic === 'P7') {
    const end = text.indexOf('ENDHDR\n');
    if (end < 0) throw new Error('Invalid PAM header');
    const header = text.slice(0, end);
    const field = (name: string) => Number(new RegExp(`${name} (\\d+)`).exec(header)?.[1] ?? 0);
    const width = field('WIDTH');
    const height = field('HEIGHT');
    const depth = field('DEPTH');
    const maxval = field('MAXVAL') || 255;
    const body = bytes.subarray(end + 7);
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const s = i * depth;
      const scale = (v: number) => Math.round((v / maxval) * 255);
      if (depth >= 3) {
        data[i * 4] = scale(body[s]);
        data[i * 4 + 1] = scale(body[s + 1]);
        data[i * 4 + 2] = scale(body[s + 2]);
      } else {
        const g = scale(body[s]);
        data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
      }
      data[i * 4 + 3] = depth === 4 || depth === 2 ? scale(body[s + depth - 1]) : 255;
    }
    return { width, height, data };
  }
  if (!/^P[1-6]$/.test(magic)) throw new Error('Not a Netpbm file');
  // Tokenise header (comments allowed), tracking byte offset of raster.
  let pos = 2;
  const tokens: string[] = [];
  const need = magic === 'P1' || magic === 'P4' ? 2 : 3;
  while (tokens.length < need) {
    while (pos < bytes.length && /\s/.test(String.fromCharCode(bytes[pos]))) pos++;
    if (bytes[pos] === 0x23) {
      while (pos < bytes.length && bytes[pos] !== 0x0a) pos++;
      continue;
    }
    const start = pos;
    while (pos < bytes.length && !/\s/.test(String.fromCharCode(bytes[pos]))) pos++;
    tokens.push(text.slice(start, pos));
  }
  pos++; // single whitespace before raster
  const width = Number(tokens[0]);
  const height = Number(tokens[1]);
  const maxval = need === 3 ? Number(tokens[2]) : 1;
  const data = new Uint8Array(width * height * 4);
  const ascii = magic === 'P1' || magic === 'P2' || magic === 'P3';
  const values: number[] = ascii ? text.slice(pos).trim().split(/\s+/).map(Number) : [];
  const sample = (index: number) => (ascii ? values[index] : bytes[pos + index]);
  const scale = (v: number) => Math.round((v / maxval) * 255);
  for (let i = 0; i < width * height; i++) {
    if (magic === 'P3' || magic === 'P6') {
      data[i * 4] = scale(sample(i * 3));
      data[i * 4 + 1] = scale(sample(i * 3 + 1));
      data[i * 4 + 2] = scale(sample(i * 3 + 2));
    } else if (magic === 'P2' || magic === 'P5') {
      const g = scale(sample(i));
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    } else if (magic === 'P1') {
      const g = sample(i) === 1 ? 0 : 255;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    } else {
      const rowBytes = Math.ceil(width / 8);
      const bit =
        (bytes[pos + Math.floor(i / width) * rowBytes + ((i % width) >> 3)] >> (7 - (i % 8))) & 1;
      const g = bit === 1 ? 0 : 255;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
    }
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

/** ICO with a PNG-embedded entry (Vista+ style). */
export function encodeIco(pngBytes: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(6 + 16 + pngBytes.length);
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, 1, true);
  out[6] = width >= 256 ? 0 : width;
  out[7] = height >= 256 ? 0 : height;
  v.setUint16(10, 1, true);
  v.setUint16(12, 32, true);
  v.setUint32(14, pngBytes.length, true);
  v.setUint32(18, 22, true);
  out.set(pngBytes, 22);
  return out;
}
export function decodeIcoPng(bytes: Uint8Array): Uint8Array {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint16(2, true) !== 1 || v.getUint16(4, true) < 1) throw new Error('Not an ICO file');
  const size = v.getUint32(14, true);
  const offset = v.getUint32(18, true);
  const entry = bytes.subarray(offset, offset + size);
  if (detectFormat(entry) !== 'png')
    throw new Error('ICO entry is BMP-embedded (legacy); PNG-embedded icons supported');
  return entry;
}

const wbmpVarint = (n: number): number[] => {
  const groups = [n & 0x7f];
  n >>= 7;
  while (n > 0) {
    groups.unshift(n & 0x7f);
    n >>= 7;
  }
  return groups.map((g, i) => (i < groups.length - 1 ? g | 0x80 : g));
};
export function encodeWbmp(img: RawImage): Uint8Array {
  const head = [0, 0, ...wbmpVarint(img.width), ...wbmpVarint(img.height)];
  const rowBytes = Math.ceil(img.width / 8);
  const body = new Uint8Array(rowBytes * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const lum = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2];
      if (lum >= 128) body[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7); // WBMP: 1 = white
    }
  }
  const out = new Uint8Array(head.length + body.length);
  out.set(head, 0);
  out.set(body, head.length);
  return out;
}
export function decodeWbmp(bytes: Uint8Array): RawImage {
  let pos = 0;
  const readVarint = () => {
    let value = 0;
    for (;;) {
      const b = bytes[pos++];
      value = (value << 7) | (b & 0x7f);
      if (!(b & 0x80)) return value;
    }
  };
  if (bytes[pos++] !== 0 || bytes[pos++] !== 0) throw new Error('Unsupported WBMP header');
  const width = readVarint();
  const height = readVarint();
  const rowBytes = Math.ceil(width / 8);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bit = (bytes[pos + y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
      const g = bit === 1 ? 255 : 0;
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

/* ---------------- swatches + LUT ---------------- */

export interface Swatch {
  name: string;
  r: number;
  g: number;
  b: number;
}

export function encodeAco(swatches: Swatch[]): Uint8Array {
  // Version 1 block then version 2 block (with UTF-16 names), as Photoshop writes.
  const parts: number[] = [];
  const u16 = (n: number) => parts.push((n >> 8) & 255, n & 255);
  u16(1);
  u16(swatches.length);
  for (const s of swatches) {
    u16(0);
    u16(s.r * 257);
    u16(s.g * 257);
    u16(s.b * 257);
    u16(0);
  }
  u16(2);
  u16(swatches.length);
  for (const s of swatches) {
    u16(0);
    u16(s.r * 257);
    u16(s.g * 257);
    u16(s.b * 257);
    u16(0);
    u16(0);
    u16(s.name.length + 1); // u32 name length incl. terminator
    for (const ch of s.name) u16(ch.charCodeAt(0));
    u16(0);
  }
  return new Uint8Array(parts);
}
export function decodeAco(bytes: Uint8Array): Swatch[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;
  const readBlock = (version: number): Swatch[] => {
    const count = v.getUint16(pos + 2, false);
    pos += 4;
    const out: Swatch[] = [];
    for (let i = 0; i < count; i++) {
      const space = v.getUint16(pos, false);
      const c = [0, 1, 2, 3].map((k) => v.getUint16(pos + 2 + k * 2, false));
      pos += 10;
      let name = `Swatch ${i + 1}`;
      if (version === 2) {
        const len = v.getUint32(pos, false);
        pos += 4;
        let text = '';
        for (let k = 0; k < len; k++) {
          const code = v.getUint16(pos, false);
          pos += 2;
          if (code) text += String.fromCharCode(code);
        }
        if (text) name = text;
      }
      if (space === 0) out.push({ name, r: c[0] >> 8, g: c[1] >> 8, b: c[2] >> 8 });
      else if (space === 2)
        out.push({ name, r: 255 - (c[0] >> 8), g: 255 - (c[1] >> 8), b: 255 - (c[2] >> 8) }); // CMYK approx
      else if (space === 8) {
        const g = Math.round((c[0] / 10000) * 255);
        out.push({ name, r: g, g, b: g });
      }
    }
    return out;
  };
  const version = v.getUint16(0, false);
  const first = readBlock(version);
  if (version === 1 && pos + 4 <= bytes.length && v.getUint16(pos, false) === 2) {
    return readBlock(2);
  }
  return first;
}

export function encodeAse(swatches: Swatch[], groupName = 'Dockflow'): Uint8Array {
  const parts: number[] = [];
  const push = (...b: number[]) => parts.push(...b);
  const u16 = (n: number) => push((n >> 8) & 255, n & 255);
  const u32 = (n: number) => push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  const f32 = (n: number) => {
    const buf = new DataView(new ArrayBuffer(4));
    buf.setFloat32(0, n, false);
    push(buf.getUint8(0), buf.getUint8(1), buf.getUint8(2), buf.getUint8(3));
  };
  const nameBlock = (name: string) => {
    u16(name.length + 1);
    for (const ch of name) u16(ch.charCodeAt(0));
    u16(0);
  };
  push(0x41, 0x53, 0x45, 0x46);
  u16(1);
  u16(0);
  u32(swatches.length + 2);
  // group start
  const groupBodyStart = parts.length;
  u16(0xc001);
  u32(0);
  const groupLenAt = parts.length - 4;
  nameBlock(groupName);
  const groupLen = parts.length - groupBodyStart - 6;
  parts[groupLenAt] = (groupLen >>> 24) & 255;
  parts[groupLenAt + 1] = (groupLen >>> 16) & 255;
  parts[groupLenAt + 2] = (groupLen >>> 8) & 255;
  parts[groupLenAt + 3] = groupLen & 255;
  for (const s of swatches) {
    const start = parts.length;
    u16(0x0001);
    u32(0);
    const lenAt = parts.length - 4;
    nameBlock(s.name);
    push(0x52, 0x47, 0x42, 0x20); // 'RGB '
    f32(s.r / 255);
    f32(s.g / 255);
    f32(s.b / 255);
    u16(2); // normal colour
    const len = parts.length - start - 6;
    parts[lenAt] = (len >>> 24) & 255;
    parts[lenAt + 1] = (len >>> 16) & 255;
    parts[lenAt + 2] = (len >>> 8) & 255;
    parts[lenAt + 3] = len & 255;
  }
  u16(0xc002);
  u32(0);
  return new Uint8Array(parts);
}
export function decodeAse(bytes: Uint8Array): Swatch[] {
  if (detectFormat(bytes) !== 'ase') throw new Error('Not an ASE file');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  const out: Swatch[] = [];
  const readName = () => {
    const len = v.getUint16(pos, false);
    pos += 2;
    let text = '';
    for (let k = 0; k < len; k++) {
      const code = v.getUint16(pos, false);
      pos += 2;
      if (code) text += String.fromCharCode(code);
    }
    return text;
  };
  while (pos + 6 <= bytes.length) {
    const type = v.getUint16(pos, false);
    const len = v.getUint32(pos + 2, false);
    pos += 6;
    const blockEnd = pos + len;
    if (type === 0x0001) {
      const name = readName();
      const model = new TextDecoder().decode(bytes.subarray(pos, pos + 4));
      pos += 4;
      if (model === 'RGB ') {
        const r = v.getFloat32(pos, false);
        const g = v.getFloat32(pos + 4, false);
        const b = v.getFloat32(pos + 8, false);
        out.push({ name, r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) });
      } else if (model === 'CMYK') {
        const [c, m, y, k] = [0, 1, 2, 3].map((i) => v.getFloat32(pos + i * 4, false));
        out.push({
          name,
          r: Math.round(255 * (1 - c) * (1 - k)),
          g: Math.round(255 * (1 - m) * (1 - k)),
          b: Math.round(255 * (1 - y) * (1 - k)),
        });
      } else if (model === 'Gray') {
        const g = Math.round(v.getFloat32(pos, false) * 255);
        out.push({ name, r: g, g, b: g });
      }
    }
    pos = blockEnd;
  }
  return out;
}

export interface CubeLut {
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  table: Float32Array;
}
export function parseCubeLut(text: string): CubeLut {
  let title = 'Untitled';
  let size = 0;
  const domainMin: [number, number, number] = [0, 0, 0];
  const domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const titleMatch = /^TITLE\s+"(.*)"$/.exec(line);
    if (titleMatch) {
      title = titleMatch[1];
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = Number(line.split(/\s+/)[1]);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      line
        .split(/\s+/)
        .slice(1)
        .forEach((n, i) => {
          domainMin[i] = Number(n);
        });
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      line
        .split(/\s+/)
        .slice(1)
        .forEach((n, i) => {
          domainMax[i] = Number(n);
        });
      continue;
    }
    if (/^[A-Z_]/.test(line)) continue;
    const nums = line.split(/\s+/).map(Number);
    if (nums.length === 3 && nums.every(Number.isFinite)) values.push(...nums);
  }
  if (!size || values.length !== size ** 3 * 3) {
    throw new Error(`Invalid .cube LUT (size ${size}, ${values.length / 3} entries)`);
  }
  return { title, size, domainMin, domainMax, table: new Float32Array(values) };
}
export function serializeCubeLut(lut: CubeLut): string {
  const lines = [
    `TITLE "${lut.title}"`,
    `LUT_3D_SIZE ${lut.size}`,
    `DOMAIN_MIN ${lut.domainMin.join(' ')}`,
    `DOMAIN_MAX ${lut.domainMax.join(' ')}`,
  ];
  for (let i = 0; i < lut.table.length; i += 3) {
    lines.push(
      `${lut.table[i].toFixed(6)} ${lut.table[i + 1].toFixed(6)} ${lut.table[i + 2].toFixed(6)}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
/** Identity or simple grade LUT generator (warm/cool/mono/contrast). */
export function generateCubeLut(
  size: number,
  grade: 'identity' | 'warm' | 'cool' | 'mono' | 'contrast',
): CubeLut {
  const table = new Float32Array(size ** 3 * 3);
  let i = 0;
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        let [rr, gg, bb] = [r / (size - 1), g / (size - 1), b / (size - 1)];
        if (grade === 'warm') {
          rr = Math.min(1, rr * 1.08);
          bb *= 0.92;
        }
        if (grade === 'cool') {
          bb = Math.min(1, bb * 1.08);
          rr *= 0.92;
        }
        if (grade === 'mono') {
          const y = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
          rr = gg = bb = y;
        }
        if (grade === 'contrast') {
          const f = (v: number) => Math.min(1, Math.max(0, (v - 0.5) * 1.25 + 0.5));
          rr = f(rr);
          gg = f(gg);
          bb = f(bb);
        }
        table[i++] = rr;
        table[i++] = gg;
        table[i++] = bb;
      }
  return { title: `Dockflow ${grade}`, size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], table };
}
export function applyCubeLut(img: RawImage, lut: CubeLut): RawImage {
  const data = new Uint8Array(img.data);
  const n = lut.size;
  const sample = (r: number, g: number, b: number, channel: number) => {
    const idx = ((b * n + g) * n + r) * 3 + channel;
    return lut.table[idx];
  };
  for (let i = 0; i < data.length; i += 4) {
    const coords = [0, 1, 2].map((c) => {
      const v = (data[i + c] / 255 - lut.domainMin[c]) / (lut.domainMax[c] - lut.domainMin[c] || 1);
      return Math.min(1, Math.max(0, v)) * (n - 1);
    });
    const lo = coords.map(Math.floor);
    const hi = lo.map((v) => Math.min(n - 1, v + 1));
    const frac = coords.map((v, c) => v - lo[c]);
    for (let c = 0; c < 3; c++) {
      let value = 0;
      for (const [rb, rw] of [
        [lo[0], 1 - frac[0]],
        [hi[0], frac[0]],
      ] as const)
        for (const [gb, gw] of [
          [lo[1], 1 - frac[1]],
          [hi[1], frac[1]],
        ] as const)
          for (const [bb, bw] of [
            [lo[2], 1 - frac[2]],
            [hi[2], frac[2]],
          ] as const)
            value += sample(rb, gb, bb, c) * rw * gw * bw;
      data[i + c] = Math.round(Math.min(1, Math.max(0, value)) * 255);
    }
  }
  return { width: img.width, height: img.height, data };
}

/* ---------------- fidelity + clipboard/drop planning ---------------- */

export interface FidelityFeature {
  feature: string;
  present: boolean;
  preserved: 'full' | 'partial' | 'flattened' | 'status';
}
export function psdFidelityReport(
  doc: DescribableDocument & {
    layers: (DescribableLayer & {
      styles?: unknown | undefined;
      smartFilters?: unknown[] | undefined;
      groupId?: string | null | undefined;
    })[];
    paths?: unknown[] | undefined;
    comps?: unknown[] | undefined;
    colorSamplers?: unknown[] | undefined;
  },
) {
  const layers = doc.layers;
  const features: FidelityFeature[] = [
    { feature: 'layers', present: layers.length > 0, preserved: 'full' },
    { feature: 'layer masks', present: layers.some((l) => l.maskPngBase64), preserved: 'full' },
    { feature: 'clipping masks', present: layers.some((l) => l.clipped), preserved: 'full' },
    { feature: 'groups', present: layers.some((l) => l.groupId), preserved: 'partial' },
    {
      feature: 'adjustment layers',
      present: layers.some((l) => l.kind === 'adjustment'),
      preserved: 'partial',
    },
    {
      feature: 'fill layers',
      present: layers.some((l) => l.kind === 'fill'),
      preserved: 'partial',
    },
    {
      feature: 'type layers (editable)',
      present: layers.some((l) => l.kind === 'text'),
      preserved: 'partial',
    },
    {
      feature: 'shape layers',
      present: layers.some((l) => l.kind === 'shape'),
      preserved: 'partial',
    },
    {
      feature: 'smart objects',
      present: layers.some((l) => l.kind === 'smart'),
      preserved: 'partial',
    },
    { feature: 'layer styles', present: layers.some((l) => l.styles), preserved: 'partial' },
    {
      feature: 'smart filters',
      present: layers.some((l) => (l.smartFilters?.length ?? 0) > 0),
      preserved: 'flattened',
    },
    { feature: 'paths', present: (doc.paths?.length ?? 0) > 0, preserved: 'status' },
    { feature: 'layer comps', present: (doc.comps?.length ?? 0) > 0, preserved: 'partial' },
    {
      feature: 'colour samplers',
      present: (doc.colorSamplers?.length ?? 0) > 0,
      preserved: 'status',
    },
    {
      feature: 'alt text',
      present: Boolean(doc.altText) || layers.some((l) => l.altText),
      preserved: 'status',
    },
  ];
  const oversize = doc.width > 30000 || doc.height > 30000;
  const warnings: string[] = [];
  if (oversize)
    warnings.push(
      'Document exceeds the 30,000 px PSD limit — save as PSB (status-only) or reduce dimensions.',
    );
  for (const f of features) {
    if (f.present && f.preserved === 'flattened')
      warnings.push(
        `${f.feature} are baked into pixels on PSD export; parameters stay in the Dockflow document.`,
      );
    if (f.present && f.preserved === 'status')
      warnings.push(`${f.feature} are not written to PSD yet (status-only).`);
  }
  return {
    format: oversize ? 'psb' : 'psd',
    oversize,
    features,
    warnings,
    compositeIncluded: true,
    thumbnailIncluded: true,
  };
}

export function clipboardPlan(kind: 'copy' | 'copy-merged' | 'paste', hasSelection: boolean) {
  return {
    kind,
    mimeTypes:
      kind === 'paste' ? ['image/png', 'image/jpeg', 'text/html', 'text/plain'] : ['image/png'],
    preservesAlpha: true,
    preservesIcc: false,
    scope: kind === 'copy-merged' ? 'composite' : hasSelection ? 'selection' : 'active-layer',
    note: 'PNG clipboard payload carries alpha; ICC profile is not embedded in clipboard PNGs (stated, not faked).',
  };
}

export function dropPlan(fileNames: string[]) {
  return fileNames.map((name) => {
    const ext = name.split('.').pop() ?? '';
    const format = formatByExtension(ext);
    return {
      name,
      format: format?.id ?? null,
      action: !format
        ? 'reject'
        : format.read === 'unsupported' || format.read === 'status-only'
          ? 'status'
          : 'open-as-document',
      message: !format
        ? 'Unknown extension — not an image format Dockflow recognises.'
        : format.read === 'full' || format.read === 'partial'
          ? `Opens as a new document (${format.name}).`
          : `${format.name} is ${format.read}: ${format.notes}`,
    };
  });
}
