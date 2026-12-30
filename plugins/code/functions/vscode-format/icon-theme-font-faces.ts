import { parseVsCodeIconThemeDocuments } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-document';
import { iconThemeFontFamily } from '@dockflow/plugin-code/functions/vscode-format/icon-theme-font-family';

/** One embedded VS Code icon-theme font, ready to register (PLAN 29). */
export interface IconThemeFontFace {
  family: string;
  dataUri: string;
  weight: string;
  style: string;
}

const DATA_URI = /^data:font\/(woff2?|ttf|otf|sfnt);base64,[A-Za-z0-9+/=]+$/;
const SAFE_TOKEN = /^[a-zA-Z0-9 _-]+$/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Embedded fonts from the persisted theme documents
 * (`dockflow.fontFaces`: font id -> data URI, written at import when
 * the theme font file was selected). Junk entries drop out. Pure.
 */
export function iconThemeFontFaces(documents: unknown): IconThemeFontFace[] {
  const parsed = parseVsCodeIconThemeDocuments(documents);
  const faces = new Map<string, IconThemeFontFace>();
  for (const doc of [parsed.file, parsed.product]) {
    const stored = asRecord(asRecord(doc?.dockflow)?.fontFaces);
    if (!stored) continue;
    const weights = new Map<string, { weight?: string; style?: string }>();
    if (Array.isArray(doc?.fonts)) {
      for (const raw of doc.fonts) {
        const font = asRecord(raw);
        if (font && typeof font.id === 'string') {
          weights.set(font.id, {
            ...(typeof font.weight === 'string' ? { weight: font.weight } : {}),
            ...(typeof font.style === 'string' ? { style: font.style } : {}),
          });
        }
      }
    }
    for (const [fontId, dataUri] of Object.entries(stored)) {
      if (typeof dataUri !== 'string' || !DATA_URI.test(dataUri)) continue;
      const meta = weights.get(fontId);
      const family = iconThemeFontFamily(fontId);
      faces.set(family, {
        family,
        dataUri,
        weight: meta?.weight && SAFE_TOKEN.test(meta.weight) ? meta.weight : 'normal',
        style: meta?.style && SAFE_TOKEN.test(meta.style) ? meta.style : 'normal',
      });
    }
  }
  return [...faces.values()];
}
