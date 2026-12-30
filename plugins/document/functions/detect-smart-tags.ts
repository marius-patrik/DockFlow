import type { SmartTag } from './core-editing';

/** Smart tags / actions on dates, names, addresses, money, contacts. */
export function detectSmartTags(text: string): SmartTag[] {
  const patterns: [SmartTag['kind'], RegExp, string[]][] = [
    [
      'date',
      /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}\b/g,
      ['addToCalendar', 'scheduleMeeting'],
    ],
    ['email', /[\w.+-]+@[\w-]+\.[\w.]+/g, ['sendMail', 'addContact']],
    ['url', /https?:\/\/\S+|www\.\S+/g, ['openLink', 'addBookmark']],
    ['phone', /\+?\d[\d ]{7,}\d/g, ['call', 'addContact']],
    ['money', /[$€£]\s?\d[\d,]*(?:\.\d{2})?/g, ['convertCurrency', 'addToSheet']],
    [
      'address',
      /\b\d+ [A-Z][a-z]+ (?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln)\b/g,
      ['showMap', 'getDirections'],
    ],
  ];
  const tags: SmartTag[] = [];
  for (const [kind, regex, actions] of patterns) {
    for (const match of text.matchAll(regex)) {
      tags.push({
        kind,
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        actions,
      });
    }
  }
  return tags.sort((a, b) => a.start - b.start);
}
