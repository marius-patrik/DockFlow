/** Command help rows for the Dictate bar, per UI language family. */
export function dictationCommandHelp(language: string): Array<[string, string]> {
  if (language.startsWith('sk'))
    return [
      ['bodka / čiarka / otáznik', '. , ?'],
      ['nový odsek / nový riadok', '¶ / ↵'],
      ['zmaž posledné slovo / zmaž vetu', '⌫'],
      ['doslova bodka', '„bodka“'],
    ];
  if (language.startsWith('cs'))
    return [
      ['tečka / čárka / otazník', '. , ?'],
      ['nový odstavec / nový řádek', '¶ / ↵'],
      ['smaž poslední slovo / smaž větu', '⌫'],
      ['doslovně tečka', '„tečka“'],
    ];
  return [
    ['period / comma / question mark', '. , ?'],
    ['new paragraph / new line', '¶ / ↵'],
    ['scratch that / delete last word', '⌫'],
    ['literal period', '“period”'],
  ];
}
