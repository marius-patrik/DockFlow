/** A URL / email typed as a whole line becomes the shape hyperlink. */
export function detectHyperlink(text: string): string {
  const trimmed = text.trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) return trimmed;
  if (/^www\.\S+\.\S+$/.test(trimmed)) return `https://${trimmed}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return '';
}

// --- Smart cut / paste spacing ---------------------------------------------
