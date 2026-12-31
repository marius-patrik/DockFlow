/**
 * English Soundex (Word "Sounds like"): first letter + three digits
 * from the consonant classes, adjacent duplicates collapsed.
 */
export function soundex(word: string): string {
  const letters = word.toUpperCase().replace(/[^A-Z]/g, '');
  if (!letters) return '';
  // A–Z consonant classes; vowels/H/W/Y carry no code.
  const codeTable = '01230120022455012623010202';
  const codeOf = (letter: string) => {
    const code = codeTable[letter.charCodeAt(0) - 65];
    return code && code !== '0' ? code : '';
  };
  let digits = '';
  let previous = codeOf(letters[0] as string);
  for (const letter of letters.slice(1)) {
    const code = codeOf(letter);
    if (code && code !== previous) digits += code;
    if (letter !== 'H' && letter !== 'W') previous = code;
    if (digits.length >= 3) break;
  }
  return `${letters[0]}${digits.padEnd(3, '0')}`.slice(0, 4);
}
