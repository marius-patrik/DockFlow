export function defaultFieldInstruction(name: string): string {
  const samples: Record<string, string> = {
    DATE: 'DATE \\@ "dd MMMM yyyy"',
    TIME: 'TIME \\@ "HH:mm"',
    PAGE: 'PAGE',
    NUMPAGES: 'NUMPAGES',
    REF: 'REF Bookmark \\h',
    PAGEREF: 'PAGEREF Bookmark \\h',
    SEQ: 'SEQ Figure \\* ARABIC',
    IF: 'IF { MERGEFIELD City } = "Example City" "home" "away"',
    FORMULA: '=SUM(ABOVE) \\# "#,##0.00"',
    HYPERLINK: 'HYPERLINK "https://example.com" "Example"',
    MERGEFIELD: 'MERGEFIELD FirstName',
    DOCPROPERTY: 'DOCPROPERTY Title',
    DOCVARIABLE: 'DOCVARIABLE Name',
    SET: 'SET Bookmark "value"',
    ASK: 'ASK Bookmark "Prompt" \\d "default"',
    FILLIN: 'FILLIN "Prompt" \\d "default"',
    SYMBOL: 'SYMBOL 169',
    LISTNUM: 'LISTNUM \\l 1',
    STYLEREF: 'STYLEREF "Heading 1"',
    QUOTE: 'QUOTE "literal text"',
  };
  return samples[name.toUpperCase()] ?? name.toUpperCase();
}
