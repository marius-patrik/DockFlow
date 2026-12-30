/**
 * Document §8 Mailings merge-field docx round-trip engine.
 * Pure functions converting between Dockflow merge templates
 * («Field» / {{Field}}, «AddressBlock», «GreetingLine») and the
 * WordprocessingML field markup Word writes into word/document.xml:
 * complex fields (fldChar begin / instrText / separate / result /
 * end) for MERGEFIELD, ADDRESSBLOCK and GREETINGLINE, with field
 * switches (\b \f \m \v, \e \l \c \d …) preserved through the
 * segment model. Parsing accepts both complex fields and
 * w:fldSimple, split instrText runs, nested fields (a MERGEFIELD
 * inside an IF survives; the unsupported outer field is named in
 * issues and its result text kept), tabs/breaks/paragraphs, and
 * XML entities. Anything unsupported or malformed is a named
 * issue, never a silent drop. Wiring into the document file
 * save/load path and the Mailings panel remain separate work.
 */
import { addressBlock, greetingLine, matchFields } from './mailings';

export type DocxMergeFieldKind = 'mergefield' | 'addressblock' | 'greetingline';

export interface DocxMergeFieldSwitch {
  /** Switch letter without the backslash, e.g. 'b', 'f', 'l', '*'. */
  name: string;
  /** Switch argument, or null for a flag switch (\d, \m, \v). */
  value: string | null;
}

export interface DocxMergeField {
  kind: DocxMergeFieldKind;
  /** Recipient field name for MERGEFIELD; null for the block fields. */
  fieldName: string | null;
  switches: DocxMergeFieldSwitch[];
  /** Canonical field instruction, e.g. 'MERGEFIELD FirstName \\b "Dr. "'. */
  instruction: string;
  /** Cached field result text (placeholder or rendered record value). */
  resultText: string;
}

export type DocxMergeSegment =
  { type: 'text'; text: string } | { type: 'field'; field: DocxMergeField };

export interface DocxMergeSegmentsResult {
  segments: DocxMergeSegment[];
  fields: DocxMergeField[];
  issues: string[];
}

const KIND_INSTRUCTION: Record<DocxMergeFieldKind, string> = {
  mergefield: 'MERGEFIELD',
  addressblock: 'ADDRESSBLOCK',
  greetingline: 'GREETINGLINE',
};

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    const named: Record<string, string> = {
      amp: '&',
      lt: '<',
      gt: '>',
      quot: '"',
      apos: "'",
    };
    return named[body] ?? match;
  });
}

const quoteInstructionArg = (value: string) =>
  /^[\p{L}\p{N}_]+$/u.test(value) ? value : `"${value.replace(/"/g, '\\"')}"`;

/** Build the canonical instruction for a merge field. */
export function mergeFieldInstruction(field: {
  kind: DocxMergeFieldKind;
  fieldName?: string | null;
  switches?: DocxMergeFieldSwitch[];
}): string {
  const parts = [KIND_INSTRUCTION[field.kind]];
  if (field.kind === 'mergefield' && field.fieldName)
    parts.push(quoteInstructionArg(field.fieldName));
  for (const sw of field.switches ?? []) {
    parts.push(
      sw.value === null ? `\\${sw.name}` : `\\${sw.name} ${quoteInstructionArg(sw.value)}`,
    );
  }
  return parts.join(' ');
}

interface InstructionToken {
  text: string;
  quoted: boolean;
}

function tokenizeInstruction(instruction: string): InstructionToken[] {
  const tokens: InstructionToken[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === '"') {
      let text = '';
      i++;
      while (i < instruction.length && instruction[i] !== '"') {
        if (instruction[i] === '\\' && instruction[i + 1] === '"') {
          text += '"';
          i += 2;
        } else {
          text += instruction[i];
          i++;
        }
      }
      i++;
      tokens.push({ text, quoted: true });
    } else {
      let text = '';
      while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
        text += instruction[i];
        i++;
      }
      tokens.push({ text, quoted: false });
    }
  }
  return tokens;
}

/**
 * Parse one field instruction. Returns the merge field (resultText
 * empty; the caller fills the cached result) or a null field with a
 * named issue for non-merge / malformed instructions.
 */
export function parseMergeFieldInstruction(instruction: string): {
  field: DocxMergeField | null;
  issues: string[];
} {
  const tokens = tokenizeInstruction(instruction.trim());
  const name = (tokens[0]?.text ?? '').toUpperCase();
  const kind = (Object.keys(KIND_INSTRUCTION) as DocxMergeFieldKind[]).find(
    (k) => KIND_INSTRUCTION[k] === name,
  );
  if (!kind) return { field: null, issues: [`unsupported-field:${name || '(empty)'}`] };
  const issues: string[] = [];
  let index = 1;
  let fieldName: string | null = null;
  if (kind === 'mergefield') {
    const arg = tokens[index];
    if (!arg || (!arg.quoted && arg.text.startsWith('\\'))) {
      return { field: null, issues: ['mergefield-missing-name'] };
    }
    fieldName = arg.text.trim().slice(0, 200);
    index++;
    if (!fieldName) return { field: null, issues: ['mergefield-missing-name'] };
  }
  const switches: DocxMergeFieldSwitch[] = [];
  while (index < tokens.length) {
    const token = tokens[index] as InstructionToken;
    if (!token.quoted && /^\\.$/.test(token.text)) {
      const next = tokens[index + 1];
      if (next && (next.quoted || !next.text.startsWith('\\'))) {
        switches.push({ name: token.text[1] as string, value: next.text });
        index += 2;
      } else {
        switches.push({ name: token.text[1] as string, value: null });
        index++;
      }
    } else {
      issues.push(`unexpected-field-argument:${token.text}`);
      index++;
    }
  }
  const field: DocxMergeField = {
    kind,
    fieldName,
    switches,
    instruction: '',
    resultText: '',
  };
  field.instruction = mergeFieldInstruction(field);
  return { field, issues };
}

export interface TemplateToDocxOptions {
  /** When given, cached field results render this recipient. */
  record?: Record<string, string>;
  mapping?: Record<string, string | null>;
  mergeFieldSwitches?: DocxMergeFieldSwitch[];
  addressBlockSwitches?: DocxMergeFieldSwitch[];
  greetingLineSwitches?: DocxMergeFieldSwitch[];
}

const TEMPLATE_FIELD = /«([^»]*)»|\{\{([^}]*)\}\}/g;
const UNSUPPORTED_TEMPLATE =
  /^(#if\b|else$|\/if$|skipif\b|nextrecord|mergerecord$|mergesequence$)/i;

function recordValue(record: Record<string, string>, fieldName: string): string {
  const exact = record[fieldName];
  if (exact !== undefined) return exact;
  const found = Object.keys(record).find((key) => fold(key) === fold(fieldName));
  return found ? (record[found] as string) : '';
}

function templateFieldKind(raw: string): DocxMergeFieldKind {
  const folded = fold(raw);
  if (folded === 'addressblock') return 'addressblock';
  if (folded === 'greetingline') return 'greetingline';
  return 'mergefield';
}

function switchesFor(kind: DocxMergeFieldKind, options: TemplateToDocxOptions) {
  if (kind === 'addressblock') return options.addressBlockSwitches ?? [];
  if (kind === 'greetingline') return options.greetingLineSwitches ?? [];
  return options.mergeFieldSwitches ?? [];
}

function templateResultText(
  kind: DocxMergeFieldKind,
  fieldName: string | null,
  switches: DocxMergeFieldSwitch[],
  options: TemplateToDocxOptions,
  mapping: Record<string, string | null>,
): string {
  if (!options.record) {
    if (kind === 'addressblock') return '«AddressBlock»';
    if (kind === 'greetingline') return '«GreetingLine»';
    return `«${fieldName}»`;
  }
  if (kind === 'addressblock') return addressBlock(options.record, mapping, { country: true });
  if (kind === 'greetingline') {
    const fallback = switches.find((s) => s.name === 'e')?.value ?? undefined;
    return greetingLine(options.record, mapping, fallback === undefined ? {} : { fallback });
  }
  const value = recordValue(options.record, fieldName as string);
  const before = switches.find((s) => s.name === 'b')?.value ?? '';
  const after = switches.find((s) => s.name === 'f')?.value ?? '';
  return value ? `${before}${value}${after}` : '';
}

function buildTemplateField(
  raw: string,
  options: TemplateToDocxOptions,
  mapping: Record<string, string | null>,
): { field: DocxMergeField | null; issue: string | null } {
  if (!raw) return { field: null, issue: 'empty-merge-field' };
  if (UNSUPPORTED_TEMPLATE.test(raw))
    return { field: null, issue: `unsupported-template-field:${raw.split(/\s/)[0]}` };
  const kind = templateFieldKind(raw);
  const fieldName = kind === 'mergefield' ? raw.slice(0, 200) : null;
  if (fieldName && /[«»{}<>\n\r]/.test(fieldName))
    return { field: null, issue: `invalid-merge-field-name:${fieldName}` };
  const switches = switchesFor(kind, options);
  const field: DocxMergeField = {
    kind,
    fieldName,
    switches: switches.map((s) => ({ ...s })),
    instruction: '',
    resultText: templateResultText(kind, fieldName, switches, options, mapping),
  };
  field.instruction = mergeFieldInstruction(field);
  return { field, issue: null };
}

/** Split a merge template into text / merge-field segments. */
export function templateToDocxSegments(
  template: string,
  options: TemplateToDocxOptions = {},
): DocxMergeSegmentsResult {
  const segments: DocxMergeSegment[] = [];
  const fields: DocxMergeField[] = [];
  const issues: string[] = [];
  const mapping =
    options.mapping ?? (options.record ? matchFields(Object.keys(options.record)) : {});
  const pushText = (text: string) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last?.type === 'text') last.text += text;
    else segments.push({ type: 'text', text });
  };
  let cursor = 0;
  for (const match of template.matchAll(TEMPLATE_FIELD)) {
    pushText(template.slice(cursor, match.index));
    cursor = match.index + match[0].length;
    const raw = (match[1] ?? match[2] ?? '').trim();
    const { field, issue } = buildTemplateField(raw, options, mapping);
    if (!field) {
      if (issue) issues.push(issue);
      pushText(match[0]);
      continue;
    }
    fields.push(field);
    segments.push({ type: 'field', field });
  }
  pushText(template.slice(cursor));
  return { segments, fields, issues };
}

function textRunsXml(text: string): string {
  return text
    .split(/(\t|\n)/)
    .map((part) => {
      if (part === '\t') return '<w:r><w:tab/></w:r>';
      if (part === '\n') return '<w:r><w:br/></w:r>';
      if (!part) return '';
      return `<w:r><w:t xml:space="preserve">${escapeXml(part)}</w:t></w:r>`;
    })
    .join('');
}

function fieldXml(field: DocxMergeField): string {
  return [
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r>',
    `<w:r><w:instrText xml:space="preserve"> ${escapeXml(field.instruction)} </w:instrText></w:r>`,
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>',
    textRunsXml(field.resultText),
    '<w:r><w:fldChar w:fldCharType="end"/></w:r>',
  ].join('');
}

/**
 * Serialise segments as WordprocessingML. With paragraphs (default)
 * each template line becomes a w:p; otherwise a bare run fragment.
 */
export function segmentsToDocxXml(
  segments: DocxMergeSegment[],
  options: { paragraphs?: boolean } = {},
): string {
  if (options.paragraphs === false)
    return segments
      .map((s) => (s.type === 'text' ? textRunsXml(s.text) : fieldXml(s.field)))
      .join('');
  const paragraphs: DocxMergeSegment[][] = [[]];
  for (const segment of segments) {
    if (segment.type === 'field') {
      paragraphs[paragraphs.length - 1]?.push(segment);
      continue;
    }
    segment.text.split('\n').forEach((line, i) => {
      if (i > 0) paragraphs.push([]);
      if (line) paragraphs[paragraphs.length - 1]?.push({ type: 'text', text: line });
    });
  }
  return paragraphs
    .map(
      (paragraph) =>
        `<w:p>${paragraph
          .map((s) => (s.type === 'text' ? textRunsXml(s.text) : fieldXml(s.field)))
          .join('')}</w:p>`,
    )
    .join('');
}

/** Template → WordprocessingML field markup, with the segment model. */
export function templateToDocxXml(
  template: string,
  options: TemplateToDocxOptions & { paragraphs?: boolean } = {},
): DocxMergeSegmentsResult & { xml: string } {
  const result = templateToDocxSegments(template, options);
  return { ...result, xml: segmentsToDocxXml(result.segments, options) };
}

/** Segments → merge template (switches live on the field model). */
export function segmentsToTemplate(segments: DocxMergeSegment[]): string {
  return segments
    .map((s) => {
      if (s.type === 'text') return s.text;
      if (s.field.kind === 'addressblock') return '«AddressBlock»';
      if (s.field.kind === 'greetingline') return '«GreetingLine»';
      return `«${s.field.fieldName}»`;
    })
    .join('');
}

interface FieldFrame {
  instruction: string;
  simple: boolean;
  separated: boolean;
  result: DocxMergeSegment[];
}

const attrValue = (tag: string, name: string): string | null => {
  const match = tag.match(new RegExp(`(?:^|\\s)(?:w:)?${name}="([^"]*)"`));
  return match ? decodeXmlEntities(match[1] as string) : null;
};

class DocxFieldParser {
  readonly issues: string[] = [];
  readonly root: DocxMergeSegment[] = [];
  private readonly stack: FieldFrame[] = [];
  private inText = false;
  private inInstr = false;

  private target(): DocxMergeSegment[] {
    return this.stack[this.stack.length - 1]?.result ?? this.root;
  }

  private pushText(text: string): void {
    if (!text) return;
    const into = this.target();
    const last = into[into.length - 1];
    if (last?.type === 'text') last.text += text;
    else into.push({ type: 'text', text });
  }

  private closeField(): void {
    const frame = this.stack.pop();
    if (!frame) return;
    const { field, issues } = parseMergeFieldInstruction(frame.instruction);
    this.issues.push(...issues);
    const into = this.target();
    if (!field) {
      into.push(...frame.result);
      return;
    }
    // Result text is the cached rendering: literal text runs, with
    // any nested field shown as its placeholder.
    field.resultText = frame.result
      .map((seg) => (seg.type === 'text' ? seg.text : `«${seg.field.fieldName ?? seg.field.kind}»`))
      .join('');
    into.push({ type: 'field', field });
  }

  private handleText(token: string): void {
    const text = decodeXmlEntities(token);
    if (this.inInstr) {
      const frame = this.stack[this.stack.length - 1];
      if (frame) frame.instruction += text;
      else this.issues.push('instrtext-outside-field');
    } else if (this.inText) {
      this.pushText(text);
    }
  }

  private handleFldChar(token: string): void {
    const type = attrValue(token, 'fldCharType');
    if (type === 'begin') {
      this.stack.push({ instruction: '', simple: false, separated: false, result: [] });
    } else if (type === 'separate') {
      const frame = this.stack[this.stack.length - 1];
      if (frame) frame.separated = true;
      else this.issues.push('stray-field-separate');
    } else if (type === 'end') {
      if (this.stack.length === 0) this.issues.push('stray-field-end');
      else this.closeField();
    }
  }

  private handleTag(token: string): void {
    const closing = token.startsWith('</');
    const selfClosing = token.endsWith('/>');
    const name = token.replace(/^<\/?/, '').split(/[\s/>]/)[0] ?? '';
    switch (name) {
      case 'w:t':
        this.inText = !closing && !selfClosing;
        break;
      case 'w:instrText':
        this.inInstr = !closing && !selfClosing;
        break;
      case 'w:tab':
        if (!closing) this.pushText('\t');
        break;
      case 'w:br':
      case 'w:cr':
        if (!closing) this.pushText('\n');
        break;
      case 'w:p':
        if (closing && this.stack.length === 0) this.pushText('\n');
        break;
      case 'w:fldSimple':
        if (closing) this.closeField();
        else {
          this.stack.push({
            instruction: attrValue(token, 'instr') ?? '',
            simple: true,
            separated: true,
            result: [],
          });
          if (selfClosing) this.closeField();
        }
        break;
      case 'w:fldChar':
        this.handleFldChar(token);
        break;
      default:
        break;
    }
  }

  parse(xml: string): DocxMergeSegmentsResult & { template: string } {
    for (const match of xml.matchAll(/<[^>]+>|[^<]+/g)) {
      const token = match[0];
      if (token.startsWith('<')) this.handleTag(token);
      else this.handleText(token);
    }
    while (this.stack.length > 0) {
      this.issues.push('unclosed-field');
      this.closeField();
    }
    // Paragraph joins add one trailing newline; drop exactly that.
    const last = this.root[this.root.length - 1];
    if (last?.type === 'text' && last.text.endsWith('\n')) {
      last.text = last.text.slice(0, -1);
      if (!last.text) this.root.pop();
    }
    const fields = this.root
      .filter((seg): seg is Extract<DocxMergeSegment, { type: 'field' }> => seg.type === 'field')
      .map((seg) => seg.field);
    return {
      segments: this.root,
      fields,
      issues: this.issues,
      template: segmentsToTemplate(this.root),
    };
  }
}

/**
 * Parse WordprocessingML (a document.xml body or fragment) back into
 * segments + template. Merge fields become field segments; other
 * fields keep their result text and are named in issues.
 */
export function docxXmlToSegments(xml: string): DocxMergeSegmentsResult & { template: string } {
  return new DocxFieldParser().parse(xml);
}

/** Full round-trip check: template → docx XML → template. */
export function mailingsDocxRoundTrip(
  template: string,
  options: TemplateToDocxOptions = {},
): {
  xml: string;
  template: string;
  fields: DocxMergeField[];
  issues: string[];
  stable: boolean;
} {
  const written = templateToDocxXml(template, options);
  const read = docxXmlToSegments(written.xml);
  const issues = [...written.issues, ...read.issues];
  return {
    xml: written.xml,
    template: read.template,
    fields: read.fields,
    issues,
    stable: issues.length === 0 && read.template === segmentsToTemplate(written.segments),
  };
}

export function docxMergeFieldCatalogue() {
  return {
    kinds: Object.keys(KIND_INSTRUCTION) as DocxMergeFieldKind[],
    instructions: {
      mergefield: 'MERGEFIELD FirstName',
      addressblock: 'ADDRESSBLOCK \\f "<<_TITLE0_>> <<_FIRST0_>> <<_LAST0_>>" \\l 1033',
      greetingline: 'GREETINGLINE \\f "Dear <<_TITLE0_>> <<_LAST0_>>," \\e "Dear Sir or Madam,"',
    },
    switches: {
      mergefield: ['b', 'f', 'm', 'v'],
      addressblock: ['c', 'd', 'e', 'f', 'l'],
      greetingline: ['e', 'f', 'l'],
    },
    markup: ['complex-field', 'fldSimple'],
  };
}
