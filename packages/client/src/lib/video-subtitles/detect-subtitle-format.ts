import type { SubtitleFormat } from './part-01';

export function detectSubtitleFormat(name: string, content = ''): SubtitleFormat | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.srt')) return 'srt';
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.ass') || lower.endsWith('.ssa')) return 'ass';
  if (lower.endsWith('.sbv')) return 'sbv';
  if (lower.endsWith('.ttml') || lower.endsWith('.dfxp')) return 'ttml';
  if (lower.endsWith('.mpl2')) return 'mpl2';
  if (lower.endsWith('.sub')) return 'sub';
  const head = content.slice(0, 2048);
  if (/^\uFEFF?WEBVTT/.test(head)) return 'vtt';
  if (/\[Script Info\]|\[Events\]/i.test(head)) return 'ass';
  if (/<tt[\s>]|ttml/i.test(head)) return 'ttml';
  if (/^\{\d+\}\{\d+\}/m.test(head)) return 'sub';
  if (/^\[\d+\]\[\d+\]/m.test(head)) return 'mpl2';
  if (/^\d+:\d{2}:\d{2}\.\d{3},/m.test(head)) return 'sbv';
  if (/-->/m.test(head)) return 'srt';
  return null;
}
