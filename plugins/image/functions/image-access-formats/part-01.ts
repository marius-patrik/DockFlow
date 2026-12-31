export type ImageLocale = 'en' | 'cs' | 'sk';
export const IMAGE_LOCALES: ImageLocale[] = ['en', 'cs', 'sk'];
export const intlLocale = (l: ImageLocale) =>
  l === 'en' ? 'en-GB' : l === 'cs' ? 'cs-CZ' : 'sk-SK';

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

export const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, n));
};
export const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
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

/* ---------------- keyboard catalogue ---------------- */

export interface KeyboardCommand {
  id: string;
  keys: string;
  group: 'tools' | 'file' | 'layers' | 'selection' | 'view' | 'painting' | 'type' | 'panels';
  label: Record<ImageLocale, string>;
}

export const L = (en: string, cs: string, sk: string): Record<ImageLocale, string> => ({
  en,
  cs,
  sk,
});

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
  return FOCUS_ORDER[next] ?? '';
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

export const KIND_LABEL: Record<string, Record<ImageLocale, string>> = {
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
  const kind =
    KIND_LABEL[layer.kind ?? 'raster']?.[locale] ?? KIND_LABEL.raster?.[locale] ?? 'raster layer';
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
export const channelLuminance = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export function relativeLuminance({ r, g, b }: Rgb): number {
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi = 0, lo = 0] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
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
  const n = Number.parseInt(m[1] ?? '', 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};
