/**
 * Document §8 Mailings — docx merge-field round-trip engine
 * (.agents/notes/requirements/document-mailings.md).
 *
 * Pure, junk-tolerant conversion between Dockflow merge templates
 * («Field» / {{Field}} / «AddressBlock» / «GreetingLine») and the Word
 * field instructions stored in .docx (MERGEFIELD / ADDRESSBLOCK /
 * GREETINGLINE), including their switches, simple-field XML
 * (w:fldSimple) and complex-field XML (w:fldChar begin/separate/end
 * with w:instrText). Unsupported field types and switches are refused
 * by name, never silently dropped, so a round-trip either preserves a
 * field exactly (canonical form) or says why it cannot.
 */

export type MailMergeField =
  | {
      kind: 'mergefield';
      name: string;
      /** \b — text inserted before a non-empty value. */
      before?: string;
      /** \f — text inserted after a non-empty value. */
      after?: string;
      /** \m — field is a mapped field. */
      mapped?: boolean;
      /** \v — vertical formatting for East Asian text. */
      vertical?: boolean;
      /** \@ — date/time picture. */
      datePicture?: string;
      /** \# — numeric picture. */
      numericPicture?: string;
      /** \* — general format switches (Upper, Lower, FirstCap, Caps, MERGEFORMAT…). */
      format?: string[];
    }
  | {
      kind: 'addressblock';
      /** \c — country/region code. */
      countryCode?: string;
      /** \d — do not include the country/region in the address. */
      omitCountry?: boolean;
      /** \e — excluded country/region name. */
      excludedCountry?: string;
      /** \f — name/address format string (<<_COMPANY_>> style tokens). */
      format?: string;
      /** \l — language id. */
      languageId?: string;
    }
  | {
      kind: 'greetingline';
      /** \e — fallback text when the recipient name is invalid. */
      fallback?: string;
      /** \f — greeting format string (<<_TITLE0_>> style tokens). */
      format?: string;
      /** \l — language id. */
      languageId?: string;
    };

export type ParseFieldResult = { ok: true; field: MailMergeField } | { ok: false; reason: string };

const MAX_INSTRUCTION = 4096;
const MAX_FIELDS = 512;

/** Split an instruction into bare words, quoted strings and \switches. */
function tokenize(instruction: string): { tokens: string[] } | { error: string } {
  const tokens: string[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let value = '';
      i++;
      let closed = false;
      while (i < instruction.length) {
        const c = instruction[i] as string;
        if (c === '\\' && instruction[i + 1] === '"') {
          value += '"';
          i += 2;
          continue;
        }
        if (c === '"') {
          closed = true;
          i++;
          break;
        }
        value += c;
        i++;
      }
      if (!closed) return { error: 'unterminated-quote' };
      tokens.push(`"${value}"`);
      continue;
    }
    let token = '';
    while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
      token += instruction[i];
      i++;
    }
    tokens.push(token);
  }
  return { tokens };
}

const unquote = (token: string) =>
  token.length >= 2 && token.startsWith('"') && token.endsWith('"') ? token.slice(1, -1) : token;

const quote = (value: string) => `"${value.replace(/"/g, '\\"')}"`;

/**
 * Parse one Word field instruction, e.g.
 * ` MERGEFIELD FirstName \b "Dear " \* Upper ` or
 * `ADDRESSBLOCK \f "<<_COMPANY_>>" \d`. Leading/trailing whitespace
 * (Word pads instructions) is accepted; anything outside the three
 * mail-merge field types is refused by name.
 */
export function parseMailMergeFieldInstruction(value: unknown): ParseFieldResult {
  if (typeof value !== 'string' || !value.trim()) return { ok: false, reason: 'empty' };
  if (value.length > MAX_INSTRUCTION) return { ok: false, reason: 'instruction-too-long' };
  const split = tokenize(value.trim());
  if ('error' in split) return { ok: false, reason: split.error };
  const [head, ...rest] = split.tokens;
  const type = (head ?? '').toUpperCase();

  // Collect positional arguments and switches in order.
  const positional: string[] = [];
  const switches = new Map<string, string[]>();
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i] as string;
    if (token.startsWith('\\') && token.length >= 2) {
      const name = token.slice(1);
      const args: string[] = [];
      // A switch argument is the next token when it is quoted or when
      // the switch is one that always takes a value and the next token
      // is not another switch.
      const next = rest[i + 1];
      if (next !== undefined && !next.startsWith('\\')) {
        args.push(unquote(next));
        i++;
      }
      const existing = switches.get(name);
      if (existing) existing.push(...args);
      else switches.set(name, args);
    } else {
      positional.push(unquote(token));
    }
  }

  const refuseUnknown = (allowed: string[]): string | null => {
    for (const name of switches.keys()) {
      if (!allowed.includes(name)) return `unsupported-switch:\\${name}`;
    }
    return null;
  };
  const arg = (name: string): string | undefined => switches.get(name)?.[0];
  const needsArg = (name: string): string | null =>
    switches.has(name) && arg(name) === undefined ? `switch-needs-argument:\\${name}` : null;

  if (type === 'MERGEFIELD') {
    const unknown = refuseUnknown(['b', 'f', 'm', 'v', '@', '#', '*']);
    if (unknown) return { ok: false, reason: unknown };
    for (const name of ['b', 'f', '@', '#', '*']) {
      const missing = needsArg(name);
      if (missing) return { ok: false, reason: missing };
    }
    const name = positional.join(' ').trim();
    if (!name) return { ok: false, reason: 'mergefield-missing-name' };
    const field: Extract<MailMergeField, { kind: 'mergefield' }> = { kind: 'mergefield', name };
    if (arg('b') !== undefined) field.before = arg('b');
    if (arg('f') !== undefined) field.after = arg('f');
    if (switches.has('m')) field.mapped = true;
    if (switches.has('v')) field.vertical = true;
    if (arg('@') !== undefined) field.datePicture = arg('@');
    if (arg('#') !== undefined) field.numericPicture = arg('#');
    const format = switches.get('*');
    if (format?.length) field.format = format;
    return { ok: true, field };
  }

  if (type === 'ADDRESSBLOCK') {
    const unknown = refuseUnknown(['c', 'd', 'e', 'f', 'l']);
    if (unknown) return { ok: false, reason: unknown };
    for (const name of ['c', 'e', 'f', 'l']) {
      const missing = needsArg(name);
      if (missing) return { ok: false, reason: missing };
    }
    if (positional.length) return { ok: false, reason: 'addressblock-unexpected-argument' };
    const field: Extract<MailMergeField, { kind: 'addressblock' }> = { kind: 'addressblock' };
    if (arg('c') !== undefined) field.countryCode = arg('c');
    if (switches.has('d')) field.omitCountry = true;
    if (arg('e') !== undefined) field.excludedCountry = arg('e');
    if (arg('f') !== undefined) field.format = arg('f');
    if (arg('l') !== undefined) field.languageId = arg('l');
    return { ok: true, field };
  }

  if (type === 'GREETINGLINE') {
    const unknown = refuseUnknown(['e', 'f', 'l']);
    if (unknown) return { ok: false, reason: unknown };
    for (const name of ['e', 'f', 'l']) {
      const missing = needsArg(name);
      if (missing) return { ok: false, reason: missing };
    }
    if (positional.length) return { ok: false, reason: 'greetingline-unexpected-argument' };
    const field: Extract<MailMergeField, { kind: 'greetingline' }> = { kind: 'greetingline' };
    if (arg('e') !== undefined) field.fallback = arg('e');
    if (arg('f') !== undefined) field.format = arg('f');
    if (arg('l') !== undefined) field.languageId = arg('l');
    return { ok: true, field };
  }

  return { ok: false, reason: `unsupported-field:${type || 'unknown'}` };
}

/** Canonical instruction text; parse(format(field)) returns the field. */
export function formatMailMergeFieldInstruction(field: MailMergeField): string {
  if (field.kind === 'mergefield') {
    const parts = ['MERGEFIELD', /\s/.test(field.name) ? quote(field.name) : field.name];
    if (field.before !== undefined) parts.push('\\b', quote(field.before));
    if (field.after !== undefined) parts.push('\\f', quote(field.after));
    if (field.mapped) parts.push('\\m');
    if (field.vertical) parts.push('\\v');
    if (field.datePicture !== undefined) parts.push('\\@', quote(field.datePicture));
    if (field.numericPicture !== undefined) parts.push('\\#', quote(field.numericPicture));
    for (const format of field.format ?? []) parts.push('\\*', format);
    return parts.join(' ');
  }
  if (field.kind === 'addressblock') {
    const parts = ['ADDRESSBLOCK'];
    if (field.countryCode !== undefined) parts.push('\\c', quote(field.countryCode));
    if (field.omitCountry) parts.push('\\d');
    if (field.excludedCountry !== undefined) parts.push('\\e', quote(field.excludedCountry));
    if (field.format !== undefined) parts.push('\\f', quote(field.format));
    if (field.languageId !== undefined) parts.push('\\l', quote(field.languageId));
    return parts.join(' ');
  }
  const parts = ['GREETINGLINE'];
  if (field.fallback !== undefined) parts.push('\\e', quote(field.fallback));
  if (field.format !== undefined) parts.push('\\f', quote(field.format));
  if (field.languageId !== undefined) parts.push('\\l', quote(field.languageId));
  return parts.join(' ');
}

/** Template placeholder for one field («Field» style, as renderMerge reads). */
export function mailMergeFieldToTemplate(field: MailMergeField): string {
  if (field.kind === 'mergefield') return `«${field.name}»`;
  return field.kind === 'addressblock' ? '«AddressBlock»' : '«GreetingLine»';
}

export interface TemplateField {
  field: MailMergeField;
  /** The exact placeholder text found in the template. */
  placeholder: string;
  index: number;
}

/**
 * Extract every merge placeholder from a Dockflow template, in order,
 * as docx fields. «AddressBlock»/«GreetingLine» (either bracket style,
 * any case) become ADDRESSBLOCK/GREETINGLINE; rule placeholders
 * ({{#if …}}, {{SkipIf …}}, {{MergeRecord}}) are not fields and are
 * reported separately by name so nothing is silently converted.
 */
export function templateToMailMergeFields(template: unknown): {
  fields: TemplateField[];
  nonFieldPlaceholders: string[];
} {
  const text = typeof template === 'string' ? template : '';
  const fields: TemplateField[] = [];
  const nonFieldPlaceholders: string[] = [];
  for (const match of text.matchAll(/«([^»]+)»|\{\{([^}]+)\}\}/g)) {
    if (fields.length >= MAX_FIELDS) break;
    const inner = (match[1] ?? match[2] ?? '').trim();
    const placeholder = match[0];
    const folded = inner.toLowerCase().replace(/[^a-z]/g, '');
    if (folded === 'addressblock') {
      fields.push({ field: { kind: 'addressblock' }, placeholder, index: match.index });
    } else if (folded === 'greetingline') {
      fields.push({ field: { kind: 'greetingline' }, placeholder, index: match.index });
    } else if (/^(#if|else|\/if|skipif|mergerecord)\b/i.test(inner) || !inner) {
      nonFieldPlaceholders.push(placeholder);
    } else {
      fields.push({
        field: { kind: 'mergefield', name: inner },
        placeholder,
        index: match.index,
      });
    }
  }
  return { fields, nonFieldPlaceholders };
}

/**
 * Replace template placeholders with canonical docx instructions in
 * `«MERGEFIELD …»`-free form: returns the template rewritten with
 * `\u0001<instruction>\u0002` markers a docx writer can turn into
 * field runs, plus the fields in order. Non-field placeholders are
 * left untouched and reported.
 */
export function templateToDocxFieldMarkers(template: unknown): {
  text: string;
  fields: MailMergeField[];
  nonFieldPlaceholders: string[];
} {
  const source = typeof template === 'string' ? template : '';
  const { fields, nonFieldPlaceholders } = templateToMailMergeFields(source);
  let text = '';
  let cursor = 0;
  for (const entry of fields) {
    text += source.slice(cursor, entry.index);
    text += `\u0001${formatMailMergeFieldInstruction(entry.field)}\u0002`;
    cursor = entry.index + entry.placeholder.length;
  }
  text += source.slice(cursor);
  return { text, fields: fields.map((entry) => entry.field), nonFieldPlaceholders };
}

/** Inverse of templateToDocxFieldMarkers; unparseable markers are named. */
export function docxFieldMarkersToTemplate(text: unknown): {
  text: string;
  fields: MailMergeField[];
  refused: string[];
} {
  const source = typeof text === 'string' ? text : '';
  const fields: MailMergeField[] = [];
  const refused: string[] = [];
  let out = '';
  let cursor = 0;
  for (;;) {
    const start = source.indexOf('\u0001', cursor);
    const end = start === -1 ? -1 : source.indexOf('\u0002', start + 1);
    if (start === -1 || end === -1) break;
    out += source.slice(cursor, start);
    const instruction = source.slice(start + 1, end);
    const parsed = parseMailMergeFieldInstruction(instruction);
    if (parsed.ok) {
      fields.push(parsed.field);
      out += mailMergeFieldToTemplate(parsed.field);
    } else {
      refused.push(parsed.reason);
      out += source.slice(start, end + 1);
    }
    cursor = end + 1;
  }
  out += source.slice(cursor);
  return { text: out, fields, refused };
}

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const unescapeXml = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** One w:fldSimple run for a field, with its cached display text. */
export function mailMergeFieldToFldSimpleXml(field: MailMergeField, displayText = ''): string {
  const instruction = ` ${formatMailMergeFieldInstruction(field)} `;
  const display = displayText || mailMergeFieldToTemplate(field);
  return (
    `<w:fldSimple w:instr="${escapeXml(instruction)}">` +
    `<w:r><w:t xml:space="preserve">${escapeXml(display)}</w:t></w:r></w:fldSimple>`
  );
}

export interface ExtractedDocxField {
  field: MailMergeField;
  instruction: string;
  displayText: string;
  form: 'simple' | 'complex';
}

/**
 * Extract mail-merge fields from document.xml text: both w:fldSimple
 * elements and complex fields (w:fldChar begin … w:instrText …
 * separate … display runs … end). Non-mail-merge fields and
 * unterminated complex fields are reported in `refused`, by name.
 */
export function extractMailMergeFieldsFromDocumentXml(xml: unknown): {
  fields: ExtractedDocxField[];
  refused: string[];
} {
  const source = typeof xml === 'string' ? xml.slice(0, 2_000_000) : '';
  const fields: ExtractedDocxField[] = [];
  const refused: string[] = [];

  for (const match of source.matchAll(
    /<w:fldSimple\b[^>]*\bw:instr="([^"]*)"[^>]*>([\s\S]*?)<\/w:fldSimple>/g,
  )) {
    if (fields.length >= MAX_FIELDS) break;
    const instruction = unescapeXml(match[1] as string);
    const displayText = [...(match[2] as string).matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)]
      .map((run) => unescapeXml(run[1] as string))
      .join('');
    const parsed = parseMailMergeFieldInstruction(instruction);
    if (parsed.ok) fields.push({ field: parsed.field, instruction, displayText, form: 'simple' });
    else refused.push(parsed.reason);
  }

  // Complex fields: scan fldChar/instrText/w:t events in order.
  const events = source.matchAll(
    /<w:fldChar\b[^>]*\bw:fldCharType="(begin|separate|end)"[^>]*\/>|<w:instrText[^>]*>([^<]*)<\/w:instrText>|<w:t[^>]*>([^<]*)<\/w:t>/g,
  );
  let open: { instruction: string; display: string; separated: boolean } | null = null;
  for (const event of events) {
    const [, fldCharType, instrText, runText] = event;
    if (fldCharType === 'begin') {
      if (open) refused.push('nested-complex-field');
      open = { instruction: '', display: '', separated: false };
    } else if (fldCharType === 'separate') {
      if (open) open.separated = true;
      else refused.push('separate-without-begin');
    } else if (fldCharType === 'end') {
      if (!open) {
        refused.push('end-without-begin');
        continue;
      }
      const parsed = parseMailMergeFieldInstruction(unescapeXml(open.instruction));
      if (parsed.ok && fields.length < MAX_FIELDS) {
        fields.push({
          field: parsed.field,
          instruction: unescapeXml(open.instruction),
          displayText: unescapeXml(open.display),
          form: 'complex',
        });
      } else if (!parsed.ok) {
        refused.push(parsed.reason);
      }
      open = null;
    } else if (instrText !== undefined) {
      if (open && !open.separated) open.instruction += instrText;
    } else if (runText !== undefined) {
      if (open?.separated) open.display += runText;
    }
  }
  if (open) refused.push('unterminated-complex-field');

  return { fields, refused };
}

/**
 * Apply a MERGEFIELD's own formatting to a raw recipient value:
 * \* Upper/Lower/FirstCap/Caps, \# numeric picture (grouping and fixed
 * decimals), \@ date picture (yyyy MM dd HH mm ss tokens), then the
 * \b/\f affixes — which Word only emits for a non-empty value.
 * Unrecognised pictures leave the value unchanged.
 */
export function applyMergeFieldFormatting(
  field: Extract<MailMergeField, { kind: 'mergefield' }>,
  rawValue: unknown,
): string {
  let value = typeof rawValue === 'string' ? rawValue : rawValue == null ? '' : String(rawValue);
  if (!value.trim()) return '';

  if (field.numericPicture) {
    const numeric = Number(value.replace(/[\s,]/g, ''));
    if (Number.isFinite(numeric)) {
      const decimals = field.numericPicture.split('.')[1]?.replace(/[^0#]/g, '').length ?? 0;
      const grouped = field.numericPicture.includes(',');
      value = numeric.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: grouped,
      });
    }
  }
  if (field.datePicture) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      const pad = (n: number) => String(n).padStart(2, '0');
      value = field.datePicture
        .replace(/yyyy/g, String(date.getFullYear()))
        .replace(/MM/g, pad(date.getMonth() + 1))
        .replace(/dd/g, pad(date.getDate()))
        .replace(/HH/g, pad(date.getHours()))
        .replace(/mm/g, pad(date.getMinutes()))
        .replace(/ss/g, pad(date.getSeconds()));
    }
  }
  for (const format of field.format ?? []) {
    const name = format.toLowerCase();
    if (name === 'upper') value = value.toUpperCase();
    else if (name === 'lower') value = value.toLowerCase();
    else if (name === 'firstcap') value = value.charAt(0).toUpperCase() + value.slice(1);
    else if (name === 'caps')
      value = value.replace(
        /(^|[^\p{L}])(\p{L})/gu,
        (_whole, prefix: string, letter: string) => prefix + letter.toUpperCase(),
      );
    // MERGEFORMAT / CHARFORMAT govern run formatting, not the text.
  }
  return `${field.before ?? ''}${value}${field.after ?? ''}`;
}

/**
 * Check extracted/template fields against a recipient table's field
 * names: MERGEFIELD names with no matching column (case-insensitive)
 * are named, so an imported .docx's broken fields surface before a
 * merge run instead of rendering blank.
 */
export function unknownMergeFieldNames(
  fields: MailMergeField[],
  recipientFields: string[],
): string[] {
  const known = new Set(recipientFields.map((name) => name.trim().toLowerCase()));
  const unknown: string[] = [];
  for (const field of fields) {
    if (field.kind !== 'mergefield') continue;
    if (!known.has(field.name.trim().toLowerCase()) && !unknown.includes(field.name)) {
      unknown.push(field.name);
    }
  }
  return unknown;
}

/** Catalogue of the docx merge-field kinds and their switches. */
export function docxMergeFieldCatalogue(): {
  kinds: { kind: MailMergeField['kind']; instruction: string; switches: string[] }[];
} {
  return {
    kinds: [
      {
        kind: 'mergefield',
        instruction: 'MERGEFIELD',
        switches: ['\\b', '\\f', '\\m', '\\v', '\\@', '\\#', '\\*'],
      },
      {
        kind: 'addressblock',
        instruction: 'ADDRESSBLOCK',
        switches: ['\\c', '\\d', '\\e', '\\f', '\\l'],
      },
      { kind: 'greetingline', instruction: 'GREETINGLINE', switches: ['\\e', '\\f', '\\l'] },
    ],
  };
}

/**
 * Template → document.xml body fragment: literal text becomes runs,
 * merge placeholders become w:fldSimple fields whose cached display
 * text is the record value when one is supplied.
 */
export function templateToDocxXml(
  template: string,
  options: { record?: Record<string, string> } = {},
): { xml: string; fields: MailMergeField[]; nonFieldPlaceholders: string[] } {
  const source = typeof template === 'string' ? template : '';
  const { fields, nonFieldPlaceholders } = templateToMailMergeFields(source);
  let xml = '';
  let cursor = 0;
  for (const entry of fields) {
    const literal = source.slice(cursor, entry.index);
    if (literal) xml += `<w:r><w:t xml:space="preserve">${escapeXml(literal)}</w:t></w:r>`;
    const display =
      entry.field.kind === 'mergefield' ? (options.record?.[entry.field.name] ?? '') : '';
    xml += mailMergeFieldToFldSimpleXml(entry.field, display);
    cursor = entry.index + entry.placeholder.length;
  }
  const tail = source.slice(cursor);
  if (tail) xml += `<w:r><w:t xml:space="preserve">${escapeXml(tail)}</w:t></w:r>`;
  return { xml, fields: fields.map((entry) => entry.field), nonFieldPlaceholders };
}

/**
 * document.xml → template segments: literal runs and merge fields in
 * document order, plus the reconstructed template text. Fields that
 * cannot be represented are named in `refused`.
 */
export function docxXmlToSegments(xml: string): {
  segments: ({ type: 'text'; text: string } | { type: 'field'; field: MailMergeField })[];
  template: string;
  refused: string[];
} {
  const source = typeof xml === 'string' ? xml.slice(0, 2_000_000) : '';
  const segments: ({ type: 'text'; text: string } | { type: 'field'; field: MailMergeField })[] =
    [];
  const refused: string[] = [];
  const tokenPattern =
    /<w:fldSimple\b[^>]*\bw:instr="([^"]*)"[^>]*>[\s\S]*?<\/w:fldSimple>|<w:t[^>]*>([^<]*)<\/w:t>/g;
  let last = 0;
  for (const match of source.matchAll(tokenPattern)) {
    if (match.index > last && segments.length === 0) {
      // Leading markup carries no text; literal text only comes from runs.
    }
    last = match.index + match[0].length;
    if (match[1] !== undefined) {
      const parsed = parseMailMergeFieldInstruction(unescapeXml(match[1]));
      if (parsed.ok) segments.push({ type: 'field', field: parsed.field });
      else refused.push(parsed.reason);
    } else if (match[2]) {
      segments.push({ type: 'text', text: unescapeXml(match[2]) });
    }
  }
  const template = segments
    .map((segment) =>
      segment.type === 'text' ? segment.text : mailMergeFieldToTemplate(segment.field),
    )
    .join('');
  return { segments, template, refused };
}

/** Template → docx XML → template; reports whether fields survive. */
export function mailingsDocxRoundTrip(
  template: string,
  options: { record?: Record<string, string> } = {},
): {
  xml: string;
  template: string;
  fields: MailMergeField[];
  nonFieldPlaceholders: string[];
  refused: string[];
  ok: boolean;
} {
  const forward = templateToDocxXml(template, options);
  const back = docxXmlToSegments(forward.xml);
  const backFields = back.segments
    .filter((segment) => segment.type === 'field')
    .map((segment) => (segment as { field: MailMergeField }).field);
  return {
    xml: forward.xml,
    template: back.template,
    fields: forward.fields,
    nonFieldPlaceholders: forward.nonFieldPlaceholders,
    refused: back.refused,
    ok: back.refused.length === 0 && JSON.stringify(backFields) === JSON.stringify(forward.fields),
  };
}
