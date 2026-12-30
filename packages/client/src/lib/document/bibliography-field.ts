import type { CitationStyle, SourceRecord, SourceType } from './references';
import { normalizeSource, parseAuthor } from './references';

/**
 * Bibliography field round-trip (Word parity §7 Citations &
 * Bibliography): the `BIBLIOGRAPHY` field instruction carried by
 * `w:instrText` / `w:fldSimple/@w:instr` in a .docx package, plus the
 * bibliography sources part Word stores the records in — a custom XML
 * part whose root is `b:Sources` in the bibliography namespace
 * (ISO/IEC 29500 §22.6), e.g.
 *
 *   <b:Sources SelectedStyle="\APA.XSL" StyleName="APA"
 *     xmlns:b="http://schemas.openxmlformats.org/officeDocument/2006/bibliography">
 *     <b:Source>
 *       <b:Tag>Smi20</b:Tag><b:SourceType>Book</b:SourceType>
 *       <b:Author><b:Author><b:NameList><b:Person>
 *         <b:Last>Smith</b:Last><b:First>John</b:First>
 *       </b:Person></b:NameList></b:Author></b:Author>
 *       <b:Title>…</b:Title><b:Year>2020</b:Year>
 *     </b:Source>
 *   </b:Sources>
 *
 * Field switches (Microsoft field reference): `\l locale` display
 * locale, `\f locale` include only sources whose language is Default
 * or that locale; Word also writes `\m Tag` to restrict the list to
 * one source tag. A locale is an LCID number (`1033`) or a language
 * tag (`en-US`).
 *
 * The editor's `SourceRecord` (references.ts) is narrower than the XML
 * source, so conversion names its losses explicitly instead of
 * dropping data silently: unknown flat `b:*` fields are preserved in
 * `fields`, contributor roles other than Author, corporate authors,
 * GUID/LCID and unmapped fields are named on the way to a record, and
 * the placeholder flag is named on the way back. Anything that cannot
 * round-trip exactly refuses by name (`field: null` / `part: null`).
 * Contract: .agents/requirements/document-references.md.
 */

export const BIBLIOGRAPHY_NAMESPACE =
  'http://schemas.openxmlformats.org/officeDocument/2006/bibliography';

/** The 17 source types the bibliography schema defines (§22.6.2.51). */
export const WORD_SOURCE_TYPES = [
  'Art',
  'ArticleInAPeriodical',
  'Book',
  'BookSection',
  'Case',
  'ConferenceProceedings',
  'DocumentFromInternetSite',
  'ElectronicSource',
  'Film',
  'InternetSite',
  'Interview',
  'JournalArticle',
  'Misc',
  'Patent',
  'Performance',
  'Report',
  'SoundRecording',
] as const;
export type WordSourceType = (typeof WORD_SOURCE_TYPES)[number];

const MAX_TEXT = 4000;
const str = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/* ------------------------------------------------------------------ */
/* BIBLIOGRAPHY field instruction                                      */
/* ------------------------------------------------------------------ */

export interface BibliographyField {
  /** `\l` — display locale (LCID digits or language tag); '' absent. */
  localeId: string;
  /** `\f` — only Default-language or this-locale sources; '' absent. */
  filterLocaleId: string;
  /** `\m` — only the source with this exact tag; '' absent. */
  sourceTag: string;
}

const LOCALE_RE = /^(\d{1,5}|[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*)$/;
const TAG_RE = /^[^\s"\\{}]+$/;

export function normalizeBibliographyField(value: unknown): BibliographyField {
  const v = isRecord(value) ? value : {};
  return {
    localeId: str(v.localeId, 35).trim(),
    filterLocaleId: str(v.filterLocaleId, 35).trim(),
    sourceTag: str(v.sourceTag, 255).trim(),
  };
}

/** Named representability problems; empty means serialize→parse is exact. */
export function bibliographyFieldIssues(value: unknown): string[] {
  const field = normalizeBibliographyField(value);
  const issues: string[] = [];
  if (field.localeId && !LOCALE_RE.test(field.localeId)) {
    issues.push(`\\l locale is not an LCID or language tag: ${field.localeId}`);
  }
  if (field.filterLocaleId && !LOCALE_RE.test(field.filterLocaleId)) {
    issues.push(`\\f locale is not an LCID or language tag: ${field.filterLocaleId}`);
  }
  if (field.sourceTag && !TAG_RE.test(field.sourceTag)) {
    issues.push(`source tag contains whitespace or field punctuation: ${field.sourceTag}`);
  }
  return issues;
}

/** Canonical `BIBLIOGRAPHY \l 1033 \f 1041 \m Smi20`; '' when invalid. */
export function serializeBibliographyField(value: unknown): string {
  if (bibliographyFieldIssues(value).length > 0) return '';
  const field = normalizeBibliographyField(value);
  const parts = ['BIBLIOGRAPHY'];
  if (field.localeId) parts.push('\\l', field.localeId);
  if (field.filterLocaleId) parts.push('\\f', field.filterLocaleId);
  if (field.sourceTag) parts.push('\\m', field.sourceTag);
  return parts.join(' ');
}

interface FieldToken {
  kind: 'word' | 'quoted' | 'switch';
  text: string;
}

function tokenizeField(instruction: string, issues: string[]): FieldToken[] {
  const tokens: FieldToken[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i += 1;
    } else if (ch === '"') {
      let text = '';
      i += 1;
      let closed = false;
      while (i < instruction.length) {
        const c = instruction[i] as string;
        if (c === '\\' && i + 1 < instruction.length) {
          text += instruction[i + 1];
          i += 2;
        } else if (c === '"') {
          closed = true;
          i += 1;
          break;
        } else {
          text += c;
          i += 1;
        }
      }
      if (!closed) issues.push('unterminated quoted string');
      tokens.push({ kind: 'quoted', text });
    } else if (ch === '\\' && /[a-zA-Z]/.test(instruction[i + 1] ?? '')) {
      tokens.push({ kind: 'switch', text: (instruction[i + 1] as string).toLowerCase() });
      i += 2;
    } else {
      let text = '';
      while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
        text += instruction[i];
        i += 1;
      }
      tokens.push({ kind: 'word', text });
    }
  }
  return tokens;
}

export interface BibliographyFieldParseResult {
  field: BibliographyField | null;
  issues: string[];
}

/**
 * Parse one BIBLIOGRAPHY instruction (braces/whitespace tolerated).
 * Refuses by name on a non-BIBLIOGRAPHY field, a bare argument (the
 * field takes none), an unknown/duplicate switch, a switch missing
 * its argument, or a malformed locale/tag.
 */
export function parseBibliographyField(instruction: unknown): BibliographyFieldParseResult {
  const raw = str(instruction).trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!raw) return { field: null, issues: ['empty field instruction'] };
  const issues: string[] = [];
  const tokens = tokenizeField(raw, issues);
  const [head, ...rest] = tokens;
  if (!head || head.kind !== 'word' || head.text.toUpperCase() !== 'BIBLIOGRAPHY') {
    return { field: null, issues: [`not a BIBLIOGRAPHY field: ${head?.text ?? ''}`] };
  }
  const field: BibliographyField = { localeId: '', filterLocaleId: '', sourceTag: '' };
  const seen = new Set<string>();
  let i = 0;
  while (i < rest.length) {
    const token = rest[i] as FieldToken;
    if (token.kind !== 'switch') {
      issues.push(`unexpected argument: ${token.text}`);
      i += 1;
      continue;
    }
    const sw = token.text;
    if (seen.has(sw)) issues.push(`duplicate switch \\${sw}`);
    seen.add(sw);
    const arg = rest[i + 1];
    if (!arg || arg.kind === 'switch') {
      issues.push(`switch \\${sw} missing its argument`);
      i += 1;
      continue;
    }
    i += 2;
    switch (sw) {
      case 'l':
        field.localeId = arg.text;
        break;
      case 'f':
        field.filterLocaleId = arg.text;
        break;
      case 'm':
        field.sourceTag = arg.text;
        break;
      default:
        issues.push(`unknown switch \\${sw}`);
    }
  }
  issues.push(...bibliographyFieldIssues(field));
  return issues.length > 0 ? { field: null, issues } : { field, issues };
}

/* ------------------------------------------------------------------ */
/* b:Sources custom XML part                                           */
/* ------------------------------------------------------------------ */

export type BibliographyContributor =
  | { kind: 'person'; last: string; first: string; middle: string }
  | { kind: 'corporate'; name: string };

export interface BibliographyXmlSource {
  /** `b:Tag` — the identifier CITATION fields reference; case-sensitive. */
  tag: string;
  /** `b:SourceType` — one of WORD_SOURCE_TYPES. */
  sourceType: string;
  /** `b:Guid` — '' when absent. */
  guid: string;
  /** `b:LCID` — source language; '' means Default. */
  lcid: string;
  /** `b:Author` roles (Author, Editor, Translator, …) → contributors. */
  contributors: Record<string, BibliographyContributor[]>;
  /** Every other flat `b:*` element, preserved verbatim by local name. */
  fields: Record<string, string>;
}

export interface BibliographySourcesPart {
  /** `SelectedStyle` attribute, e.g. `\APA.XSL`; '' when absent. */
  selectedStyle: string;
  /** `StyleName` attribute, e.g. `APA`; '' when absent. */
  styleName: string;
  /** `URI` attribute; '' when absent. */
  uri: string;
  sources: BibliographyXmlSource[];
}

const FIELD_NAME_RE = /^[A-Za-z][A-Za-z0-9]*$/;
const GUID_RE =
  /^\{?[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}?$/;
// XML 1.0 forbids most C0 controls (tab, LF and CR stay legal) plus
// U+FFFE/U+FFFF; they cannot be written at all. Checked by code point
// so no control character sits in a regex literal.
function hasXmlInvalidControl(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0xfffe ||
      code === 0xffff
    ) {
      return true;
    }
  }
  return false;
}

function normalizeContributor(value: unknown): BibliographyContributor | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'corporate') {
    const name = str(value.name, 500).trim();
    return name ? { kind: 'corporate', name } : null;
  }
  const last = str(value.last, 500).trim();
  const first = str(value.first, 500).trim();
  const middle = str(value.middle, 500).trim();
  return last || first || middle ? { kind: 'person', last, first, middle } : null;
}

function normalizeStringRecord(value: unknown, cap: number): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isRecord(value)) return out;
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') out[key] = entry.slice(0, cap);
  }
  return out;
}

/** Junk-tolerant normaliser: trims, caps, drops empty contributors. */
export function normalizeBibliographyXmlSource(value: unknown): BibliographyXmlSource {
  const v = isRecord(value) ? value : {};
  const contributors: Record<string, BibliographyContributor[]> = {};
  if (isRecord(v.contributors)) {
    for (const [role, list] of Object.entries(v.contributors)) {
      if (!Array.isArray(list)) continue;
      const people = list
        .map(normalizeContributor)
        .filter((person): person is BibliographyContributor => person !== null)
        .slice(0, 100);
      if (people.length > 0) contributors[role] = people;
    }
  }
  return {
    tag: str(v.tag, 255).trim(),
    sourceType: str(v.sourceType, 100).trim(),
    guid: str(v.guid, 100).trim(),
    lcid: str(v.lcid, 35).trim(),
    contributors,
    fields: normalizeStringRecord(v.fields, MAX_TEXT),
  };
}

export function normalizeBibliographySourcesPart(value: unknown): BibliographySourcesPart {
  const v = isRecord(value) ? value : {};
  return {
    selectedStyle: str(v.selectedStyle, 255).trim(),
    styleName: str(v.styleName, 255).trim(),
    uri: str(v.uri, 2000).trim(),
    sources: (Array.isArray(v.sources) ? v.sources : [])
      .slice(0, 5000)
      .map(normalizeBibliographyXmlSource),
  };
}

/** Named representability problems; empty means serialize→parse is exact. */
export function bibliographySourcesIssues(value: unknown): string[] {
  const part = normalizeBibliographySourcesPart(value);
  const issues: string[] = [];
  for (const [label, text] of [
    ['SelectedStyle', part.selectedStyle],
    ['StyleName', part.styleName],
    ['URI', part.uri],
  ] as const) {
    if (hasXmlInvalidControl(text)) issues.push(`${label} contains XML-invalid control characters`);
  }
  const seenTags = new Set<string>();
  for (const source of part.sources) {
    const where = source.tag || '(untagged source)';
    if (!source.tag) issues.push('source missing b:Tag');
    else if (!TAG_RE.test(source.tag)) {
      issues.push(`b:Tag contains whitespace or field punctuation: ${source.tag}`);
    } else if (seenTags.has(source.tag)) issues.push(`duplicate b:Tag: ${source.tag}`);
    seenTags.add(source.tag);
    if (!(WORD_SOURCE_TYPES as readonly string[]).includes(source.sourceType)) {
      issues.push(`${where}: unknown b:SourceType: ${source.sourceType || '(missing)'}`);
    }
    if (source.guid && !GUID_RE.test(source.guid)) {
      issues.push(`${where}: malformed b:Guid: ${source.guid}`);
    }
    if (source.lcid && !/^\d{1,5}$/.test(source.lcid)) {
      issues.push(`${where}: b:LCID is not numeric: ${source.lcid}`);
    }
    for (const role of Object.keys(source.contributors)) {
      if (!FIELD_NAME_RE.test(role)) issues.push(`${where}: invalid contributor role: ${role}`);
    }
    for (const [name, text] of Object.entries(source.fields)) {
      if (!FIELD_NAME_RE.test(name)) issues.push(`${where}: invalid field element name: ${name}`);
      if (['Tag', 'SourceType', 'Guid', 'LCID', 'Author'].includes(name)) {
        issues.push(`${where}: field ${name} belongs in its own property, not fields`);
      }
      if (hasXmlInvalidControl(text)) {
        issues.push(`${where}: b:${name} contains XML-invalid control characters`);
      }
    }
  }
  return issues;
}

const escapeXmlText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#13;');
const escapeXmlAttr = (text: string): string =>
  escapeXmlText(text).replace(/"/g, '&quot;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');

/**
 * Canonical serialisation of the sources part: `b:` prefix, root
 * attributes in SelectedStyle/StyleName/URI order, each source's
 * Tag/SourceType/Guid/LCID/Author first, then flat fields sorted by
 * name. Returns '' when the part has representability issues.
 */
export function serializeBibliographySourcesXml(value: unknown): string {
  if (bibliographySourcesIssues(value).length > 0) return '';
  const part = normalizeBibliographySourcesPart(value);
  const attrs = [
    part.selectedStyle ? ` SelectedStyle="${escapeXmlAttr(part.selectedStyle)}"` : '',
    part.styleName ? ` StyleName="${escapeXmlAttr(part.styleName)}"` : '',
    part.uri ? ` URI="${escapeXmlAttr(part.uri)}"` : '',
    ` xmlns:b="${BIBLIOGRAPHY_NAMESPACE}"`,
  ].join('');
  const lines = [`<b:Sources${attrs}>`];
  for (const source of part.sources) {
    lines.push('  <b:Source>');
    lines.push(`    <b:Tag>${escapeXmlText(source.tag)}</b:Tag>`);
    lines.push(`    <b:SourceType>${escapeXmlText(source.sourceType)}</b:SourceType>`);
    if (source.guid) lines.push(`    <b:Guid>${escapeXmlText(source.guid)}</b:Guid>`);
    if (source.lcid) lines.push(`    <b:LCID>${escapeXmlText(source.lcid)}</b:LCID>`);
    const roles = Object.keys(source.contributors).sort();
    if (roles.length > 0) {
      lines.push('    <b:Author>');
      for (const role of roles) {
        const people = source.contributors[role] as BibliographyContributor[];
        // Consecutive persons share one NameList, each corporate name
        // gets its own role element, in list order: contributor order
        // is citation order and must survive the round-trip.
        let index = 0;
        while (index < people.length) {
          const contributor = people[index] as BibliographyContributor;
          if (contributor.kind === 'corporate') {
            lines.push(
              `      <b:${role}><b:Corporate>${escapeXmlText(contributor.name)}</b:Corporate></b:${role}>`,
            );
            index += 1;
            continue;
          }
          lines.push(`      <b:${role}><b:NameList>`);
          while (index < people.length) {
            const person = people[index] as BibliographyContributor;
            if (person.kind !== 'person') break;
            const parts = [
              person.last ? `<b:Last>${escapeXmlText(person.last)}</b:Last>` : '',
              person.first ? `<b:First>${escapeXmlText(person.first)}</b:First>` : '',
              person.middle ? `<b:Middle>${escapeXmlText(person.middle)}</b:Middle>` : '',
            ].join('');
            lines.push(`        <b:Person>${parts}</b:Person>`);
            index += 1;
          }
          lines.push(`      </b:NameList></b:${role}>`);
        }
      }
      lines.push('    </b:Author>');
    }
    for (const name of Object.keys(source.fields).sort()) {
      lines.push(`    <b:${name}>${escapeXmlText(source.fields[name] as string)}</b:${name}>`);
    }
    lines.push('  </b:Source>');
  }
  lines.push('</b:Sources>');
  return lines.join('\n');
}

/* Minimal XML reader: elements, attributes, text, CDATA, comments and
 * the XML declaration. Anything outside that (DOCTYPE, processing
 * instructions in content, mixed markup in a leaf) is a named issue,
 * never a silent drop. */

interface XmlNode {
  rawName: string;
  localName: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

function decodeEntities(text: string, issues: string[]): string {
  return text.replace(/&(#x[0-9A-Fa-f]+|#\d+|[A-Za-z]+);/g, (whole, body: string) => {
    switch (body) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        const code = body.startsWith('#x')
          ? Number.parseInt(body.slice(2), 16)
          : body.startsWith('#')
            ? Number.parseInt(body.slice(1), 10)
            : Number.NaN;
        if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff) {
          return String.fromCodePoint(code);
        }
        issues.push(`unknown XML entity: ${whole}`);
        return whole;
      }
    }
  });
}

function parseXml(xml: string, issues: string[]): XmlNode | null {
  let i = 0;
  const stack: XmlNode[] = [];
  let root: XmlNode | null = null;
  const pushText = (raw: string, literal: boolean): void => {
    const top = stack[stack.length - 1];
    if (!top) {
      if (raw.trim()) issues.push('text outside the root element');
      return;
    }
    top.text += literal ? raw : decodeEntities(raw, issues);
  };
  while (i < xml.length) {
    const lt = xml.indexOf('<', i);
    if (lt === -1) {
      pushText(xml.slice(i), false);
      break;
    }
    if (lt > i) pushText(xml.slice(i, lt), false);
    if (xml.startsWith('<!--', lt)) {
      const end = xml.indexOf('-->', lt + 4);
      if (end === -1) issues.push('unterminated XML comment');
      i = end === -1 ? xml.length : end + 3;
    } else if (xml.startsWith('<![CDATA[', lt)) {
      const end = xml.indexOf(']]>', lt + 9);
      if (end === -1) issues.push('unterminated CDATA section');
      else pushText(xml.slice(lt + 9, end), true);
      i = end === -1 ? xml.length : end + 3;
    } else if (xml.startsWith('<?', lt)) {
      const end = xml.indexOf('?>', lt + 2);
      if (end === -1) issues.push('unterminated processing instruction');
      else if (stack.length > 0 || root) {
        issues.push('processing instruction inside the sources part');
      }
      i = end === -1 ? xml.length : end + 2;
    } else if (xml.startsWith('<!', lt)) {
      issues.push('DOCTYPE is not part of a bibliography sources part');
      const end = xml.indexOf('>', lt + 2);
      i = end === -1 ? xml.length : end + 1;
    } else if (xml.startsWith('</', lt)) {
      const end = xml.indexOf('>', lt + 2);
      if (end === -1) {
        issues.push('unterminated closing tag');
        break;
      }
      const name = xml.slice(lt + 2, end).trim();
      const top = stack.pop();
      if (!top || top.rawName !== name) {
        issues.push(`mismatched closing tag: </${name}>`);
      } else if (stack.length === 0) {
        if (root) issues.push('multiple root elements');
        root = top;
      }
      i = end + 1;
    } else {
      // Quote-aware scan: an attribute value may contain a literal '>'.
      let end = -1;
      let quote = '';
      for (let scan = lt + 1; scan < xml.length; scan += 1) {
        const c = xml[scan] as string;
        if (quote) {
          if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '>') {
          end = scan;
          break;
        }
      }
      if (end === -1) {
        issues.push('unterminated opening tag');
        break;
      }
      let inside = xml.slice(lt + 1, end);
      const selfClosing = inside.endsWith('/');
      if (selfClosing) inside = inside.slice(0, -1);
      const nameMatch = /^([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)/.exec(inside.trim());
      if (!nameMatch) {
        issues.push(`malformed opening tag: <${inside.trim().slice(0, 40)}>`);
        i = end + 1;
        continue;
      }
      const rawName = nameMatch[1] as string;
      const attrs: Record<string, string> = {};
      const attrSource = inside.trim().slice(rawName.length);
      const attrRe = /([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)\s*=\s*("[^"]*"|'[^']*')/g;
      for (const match of attrSource.matchAll(attrRe)) {
        const attrName = match[1] as string;
        if (attrName in attrs) issues.push(`duplicate attribute: ${attrName}`);
        attrs[attrName] = decodeEntities((match[2] as string).slice(1, -1), issues);
      }
      if (attrSource.replace(attrRe, '').trim()) {
        issues.push(`malformed attributes on <${rawName}>`);
      }
      const node: XmlNode = {
        rawName,
        localName: rawName.includes(':') ? (rawName.split(':')[1] as string) : rawName,
        attrs,
        children: [],
        text: '',
      };
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(node);
      if (selfClosing) {
        if (!parent) {
          if (root) issues.push('multiple root elements');
          root = node;
        }
      } else {
        stack.push(node);
      }
      i = end + 1;
    }
  }
  if (stack.length > 0) {
    issues.push(`unclosed element: <${(stack[stack.length - 1] as XmlNode).rawName}>`);
  }
  if (!root && issues.length === 0) issues.push('empty XML document');
  return root;
}

function leafText(node: XmlNode, issues: string[]): string {
  if (node.children.length > 0) {
    issues.push(`<${node.rawName}> contains nested elements, expected text`);
  }
  if (Object.keys(node.attrs).length > 0) {
    issues.push(`<${node.rawName}> carries attributes, expected plain text`);
  }
  const text = node.text.trim();
  if (text.length > MAX_TEXT) issues.push(`<${node.rawName}> text exceeds ${MAX_TEXT} characters`);
  return text.slice(0, MAX_TEXT);
}

function parseContributors(
  node: XmlNode,
  issues: string[],
): Record<string, BibliographyContributor[]> {
  const contributors: Record<string, BibliographyContributor[]> = {};
  if (node.text.trim()) issues.push('<b:Author> contains text outside contributor roles');
  for (const roleNode of node.children) {
    const role = roleNode.localName;
    if (!FIELD_NAME_RE.test(role)) issues.push(`invalid contributor role: ${role}`);
    const people = contributors[role] ?? [];
    for (const child of roleNode.children) {
      if (child.localName === 'Corporate') {
        const name = leafText(child, issues);
        if (name) people.push({ kind: 'corporate', name });
        else issues.push(`empty b:Corporate under b:${role}`);
      } else if (child.localName === 'NameList') {
        for (const personNode of child.children) {
          if (personNode.localName !== 'Person') {
            issues.push(`unexpected <${personNode.rawName}> inside b:NameList`);
            continue;
          }
          const person = { kind: 'person' as const, last: '', first: '', middle: '' };
          const seenParts = new Set<string>();
          for (const partNode of personNode.children) {
            const part = partNode.localName;
            if (part !== 'Last' && part !== 'First' && part !== 'Middle') {
              issues.push(`unexpected <${partNode.rawName}> inside b:Person`);
              continue;
            }
            if (seenParts.has(part)) issues.push(`duplicate b:${part} inside b:Person`);
            seenParts.add(part);
            person[part.toLowerCase() as 'last' | 'first' | 'middle'] = leafText(partNode, issues);
          }
          if (person.last || person.first || person.middle) people.push(person);
          else issues.push(`empty b:Person under b:${role}`);
        }
      } else {
        issues.push(`unexpected <${child.rawName}> inside b:${role}`);
      }
    }
    if (roleNode.children.length === 0) issues.push(`empty contributor role: b:${role}`);
    if (people.length > 0) contributors[role] = people;
  }
  return contributors;
}

export interface BibliographySourcesParseResult {
  part: BibliographySourcesPart | null;
  issues: string[];
}

/**
 * Parse a `b:Sources` part (any prefix, or the default namespace).
 * Refuses by name on malformed XML, a wrong root/namespace, unknown
 * root attributes, duplicate tags/fields, an unknown source type, or
 * nested structure the model cannot preserve.
 */
export function parseBibliographySourcesXml(xml: unknown): BibliographySourcesParseResult {
  const raw = str(xml, 2_000_000);
  if (!raw.trim()) return { part: null, issues: ['empty bibliography sources XML'] };
  const issues: string[] = [];
  const root = parseXml(raw, issues);
  if (!root) return { part: null, issues };
  if (root.localName !== 'Sources') {
    issues.push(`root element is <${root.rawName}>, expected b:Sources`);
  }
  const namespaces = new Map<string, string>();
  for (const [name, value] of Object.entries(root.attrs)) {
    if (name === 'xmlns') namespaces.set('', value);
    else if (name.startsWith('xmlns:')) namespaces.set(name.slice(6), value);
  }
  const checkNamespace = (node: XmlNode): void => {
    const prefix = node.rawName.includes(':') ? (node.rawName.split(':')[0] as string) : '';
    const uri = namespaces.get(prefix);
    if (uri === undefined) {
      if (prefix) issues.push(`undeclared namespace prefix: ${prefix}`);
    } else if (uri !== BIBLIOGRAPHY_NAMESPACE) {
      issues.push(`<${node.rawName}> is not in the bibliography namespace: ${uri}`);
    }
    for (const child of node.children) checkNamespace(child);
  };
  checkNamespace(root);
  const part: BibliographySourcesPart = { selectedStyle: '', styleName: '', uri: '', sources: [] };
  for (const [name, value] of Object.entries(root.attrs)) {
    if (name === 'xmlns' || name.startsWith('xmlns:')) continue;
    if (name === 'SelectedStyle') part.selectedStyle = value.trim();
    else if (name === 'StyleName') part.styleName = value.trim();
    else if (name === 'URI') part.uri = value.trim();
    else issues.push(`unknown b:Sources attribute: ${name}`);
  }
  if (root.text.trim()) issues.push('<b:Sources> contains text outside b:Source elements');
  for (const sourceNode of root.children) {
    if (sourceNode.localName !== 'Source') {
      issues.push(`unexpected <${sourceNode.rawName}> inside b:Sources`);
      continue;
    }
    if (Object.keys(sourceNode.attrs).length > 0) {
      issues.push('<b:Source> carries attributes, expected child elements only');
    }
    if (sourceNode.text.trim()) issues.push('<b:Source> contains text outside its fields');
    const source: BibliographyXmlSource = {
      tag: '',
      sourceType: '',
      guid: '',
      lcid: '',
      contributors: {},
      fields: {},
    };
    const seen = new Set<string>();
    for (const child of sourceNode.children) {
      const name = child.localName;
      if (seen.has(name)) issues.push(`duplicate b:${name} in one b:Source`);
      seen.add(name);
      switch (name) {
        case 'Tag':
          source.tag = leafText(child, issues);
          break;
        case 'SourceType':
          source.sourceType = leafText(child, issues);
          break;
        case 'Guid':
          source.guid = leafText(child, issues);
          break;
        case 'LCID':
          source.lcid = leafText(child, issues);
          break;
        case 'Author':
          source.contributors = parseContributors(child, issues);
          break;
        default:
          source.fields[name] = leafText(child, issues);
      }
    }
    part.sources.push(source);
  }
  issues.push(...bibliographySourcesIssues(part));
  return issues.length > 0 ? { part: null, issues } : { part, issues };
}

/* ------------------------------------------------------------------ */
/* Style + field filtering                                             */
/* ------------------------------------------------------------------ */

const STYLE_FILES: Record<CitationStyle, { selectedStyle: string; styleName: string }> = {
  apa: { selectedStyle: '\\APA.XSL', styleName: 'APA' },
  mla: { selectedStyle: '\\MLA.XSL', styleName: 'MLA' },
  chicago: { selectedStyle: '\\CHICAGO.XSL', styleName: 'Chicago' },
  harvard: { selectedStyle: '\\HARVARD.XSL', styleName: 'Harvard' },
  ieee: { selectedStyle: '\\IEEE.XSL', styleName: 'IEEE' },
  turabian: { selectedStyle: '\\TURABIAN.XSL', styleName: 'Turabian' },
};

/** Root attributes Word writes for an editor citation style. */
export function bibliographyStyleAttributes(style: CitationStyle): {
  selectedStyle: string;
  styleName: string;
} {
  return STYLE_FILES[style];
}

/** Editor style named by a part's StyleName/SelectedStyle; null if unknown. */
export function citationStyleForSourcesPart(value: unknown): CitationStyle | null {
  const part = normalizeBibliographySourcesPart(value);
  const haystack = `${part.styleName} ${part.selectedStyle}`.toLowerCase();
  for (const style of Object.keys(STYLE_FILES) as CitationStyle[]) {
    if (haystack.includes(style)) return style;
  }
  return null;
}

/**
 * Sources a BIBLIOGRAPHY field lists: `\m` keeps only the exact tag,
 * `\f` keeps Default-language (no LCID) and matching-locale sources.
 * `\l` changes display language only and filters nothing.
 */
export function filterBibliographySources(
  partValue: unknown,
  fieldValue: unknown,
): BibliographyXmlSource[] {
  const part = normalizeBibliographySourcesPart(partValue);
  const field = normalizeBibliographyField(fieldValue);
  return part.sources.filter((source) => {
    if (field.sourceTag && source.tag !== field.sourceTag) return false;
    if (field.filterLocaleId && source.lcid && source.lcid !== field.filterLocaleId) {
      return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* SourceRecord conversion, losses named                               */
/* ------------------------------------------------------------------ */

const RECORD_TO_WORD_TYPE: Record<SourceType, WordSourceType> = {
  book: 'Book',
  journal: 'JournalArticle',
  website: 'InternetSite',
  report: 'Report',
  conference: 'ConferenceProceedings',
  film: 'Film',
  other: 'Misc',
};
const WORD_TO_RECORD_TYPE: Partial<Record<WordSourceType, SourceType>> = {
  Book: 'book',
  BookSection: 'book',
  JournalArticle: 'journal',
  ArticleInAPeriodical: 'journal',
  InternetSite: 'website',
  DocumentFromInternetSite: 'website',
  ElectronicSource: 'website',
  Report: 'report',
  ConferenceProceedings: 'conference',
  Film: 'film',
  Misc: 'other',
};

export interface BibliographyConversion<T> {
  value: T;
  /** What the narrower side cannot carry, named rather than dropped. */
  losses: string[];
}

/** Editor record → XML source. Author strings follow references.ts
 * convention ("Surname, Given" or "Given Surname") and become persons. */
export function sourceRecordToBibliographyXmlSource(
  value: unknown,
): BibliographyConversion<BibliographyXmlSource> {
  const record = normalizeSource(value);
  const losses: string[] = [];
  if (record.placeholder) {
    losses.push('placeholder flag has no bibliography XML equivalent');
  }
  const fields: Record<string, string> = {};
  const put = (name: string, text: string): void => {
    if (text) fields[name] = text;
  };
  put('Title', record.title);
  put('Year', record.year);
  put('Publisher', record.publisher);
  put('City', record.city);
  put('JournalName', record.journal);
  put('Volume', record.volume);
  put('Issue', record.issue);
  put('Pages', record.pages);
  put('URL', record.url);
  const accessed = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(record.accessed.trim());
  if (accessed) {
    fields.YearAccessed = accessed[1] as string;
    fields.MonthAccessed = String(Number(accessed[2]));
    fields.DayAccessed = String(Number(accessed[3]));
  } else if (record.accessed) {
    fields.YearAccessed = record.accessed;
    losses.push(`accessed date is not ISO yyyy-mm-dd, stored as YearAccessed: ${record.accessed}`);
  }
  const authors: BibliographyContributor[] = record.authors.map((author) => {
    const { surname, given } = parseAuthor(author);
    return { kind: 'person', last: surname, first: given, middle: '' };
  });
  return {
    value: {
      tag: record.id,
      sourceType: RECORD_TO_WORD_TYPE[record.type],
      guid: '',
      lcid: '',
      contributors: authors.length > 0 ? { Author: authors } : {},
      fields,
    },
    losses,
  };
}

/** XML source → editor record; everything unmapped is named in losses. */
export function bibliographyXmlSourceToSourceRecord(
  value: unknown,
): BibliographyConversion<SourceRecord> {
  const source = normalizeBibliographyXmlSource(value);
  const losses: string[] = [];
  const mappedType = WORD_TO_RECORD_TYPE[source.sourceType as WordSourceType];
  if (!mappedType) {
    losses.push(`b:SourceType ${source.sourceType || '(missing)'} has no editor type, using other`);
  }
  if (source.guid) losses.push('b:Guid is not carried by an editor source record');
  if (source.lcid) losses.push(`b:LCID ${source.lcid} is not carried by an editor source record`);
  for (const role of Object.keys(source.contributors)) {
    if (role !== 'Author')
      losses.push(`contributor role b:${role} is not carried by an editor source record`);
  }
  const authors = (source.contributors.Author ?? []).map((contributor) => {
    if (contributor.kind === 'corporate') {
      losses.push(`corporate author becomes a plain author string: ${contributor.name}`);
      return contributor.name;
    }
    if (contributor.middle) {
      losses.push(
        `middle name folds into the given name: ${contributor.last}, ${contributor.first} ${contributor.middle}`,
      );
    }
    const given = [contributor.first, contributor.middle].filter(Boolean).join(' ');
    return given ? `${contributor.last}, ${given}` : contributor.last;
  });
  const fields = { ...source.fields };
  const take = (...names: string[]): string => {
    for (const name of names) {
      if (fields[name]) {
        const text = fields[name] as string;
        delete fields[name];
        return text;
      }
    }
    return '';
  };
  const title = take('Title', 'BookTitle', 'InternetSiteTitle');
  const journal = take('JournalName', 'PublicationTitle');
  const yearAccessed = take('YearAccessed');
  const monthAccessed = take('MonthAccessed');
  const dayAccessed = take('DayAccessed');
  const accessed =
    yearAccessed && monthAccessed && dayAccessed
      ? `${yearAccessed}-${monthAccessed.padStart(2, '0')}-${dayAccessed.padStart(2, '0')}`
      : yearAccessed;
  if ((monthAccessed || dayAccessed) && !accessed.includes('-')) {
    losses.push('partial accessed date (month/day without a full date) is not carried exactly');
  }
  const record = normalizeSource({
    id: source.tag,
    type: mappedType ?? 'other',
    authors,
    title,
    year: take('Year'),
    publisher: take('Publisher'),
    city: take('City'),
    journal,
    volume: take('Volume'),
    issue: take('Issue'),
    pages: take('Pages'),
    url: take('URL'),
    accessed,
    placeholder: false,
  });
  for (const name of Object.keys(fields).sort()) {
    losses.push(`field b:${name} is not carried by an editor source record`);
  }
  return { value: record, losses };
}

/** Whole part → editor records, losses prefixed with the source tag. */
export function bibliographySourcesPartToRecords(
  value: unknown,
): BibliographyConversion<SourceRecord[]> {
  const part = normalizeBibliographySourcesPart(value);
  const losses: string[] = [];
  const records = part.sources.map((source) => {
    const converted = bibliographyXmlSourceToSourceRecord(source);
    losses.push(...converted.losses.map((loss) => `${source.tag || '(untagged)'}: ${loss}`));
    return converted.value;
  });
  return { value: records, losses };
}

/** Editor records → a sources part in the given citation style. */
export function sourceRecordsToBibliographySourcesPart(
  records: unknown,
  style: CitationStyle = 'apa',
): BibliographyConversion<BibliographySourcesPart> {
  const list = Array.isArray(records) ? records : [];
  const losses: string[] = [];
  const sources = list.map((record) => {
    const converted = sourceRecordToBibliographyXmlSource(record);
    losses.push(
      ...converted.losses.map((loss) => `${converted.value.tag || '(untagged)'}: ${loss}`),
    );
    return converted.value;
  });
  return {
    value: { ...bibliographyStyleAttributes(style), uri: '', sources },
    losses,
  };
}
