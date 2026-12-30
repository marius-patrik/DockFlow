import { FIELD_CATALOGUE } from '../fields-catalogue';
import { applyGeneralFormat } from './apply-general-format';
import { compareValues } from './compare-values';
import { dateValue } from './date-value';
import { evaluateFormula } from './evaluate-formula';
import { HIDDEN, STATUS_ONLY } from './field-status-sets';
import type { FieldContext } from './field-types';
import { formatDatePicture } from './format-date-picture';
import { formatNumericPicture } from './format-numeric-picture';
import { parseFieldInstruction } from './parse-field-instruction';
import { property } from './property';

export function evaluateField(instruction: string, context: FieldContext = {}): string {
  const parsed = parseFieldInstruction(instruction);
  const { name, args, switches } = parsed;
  if (!name) return '';
  const entry = FIELD_CATALOGUE.find((item) => item.name === name);
  if (!entry) return `Error! Unknown field: ${name}`;
  if (STATUS_ONLY.has(name)) return `[${name}: ${entry.note ?? 'not executed'}]`;
  if (HIDDEN.has(name)) return '';

  const resolveArg = (arg: string | undefined): string => {
    if (arg === undefined) return '';
    const nested = arg.match(/^\{\s*(.+?)\s*\}$/s);
    return nested ? evaluateField(nested[1] ?? '', context) : arg;
  };
  context.seqCounters ??= {};
  const counters = context.seqCounters;
  const bump = (key: string, reset?: number) => {
    counters[key] = reset !== undefined ? reset : (counters[key] ?? 0) + 1;
    return counters[key] ?? 0;
  };

  let result = '';
  switch (name) {
    case 'DATE':
      result = formatDatePicture(dateValue(context), String(switches['@'] ?? 'dd MMMM yyyy'));
      break;
    case 'TIME':
      result = formatDatePicture(dateValue(context), String(switches['@'] ?? 'HH:mm'));
      break;
    case 'CREATEDATE':
      result = formatDatePicture(
        dateValue(context, 'createDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'SAVEDATE':
      result = formatDatePicture(
        dateValue(context, 'saveDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'PRINTDATE':
      result = formatDatePicture(
        dateValue(context, 'printDate'),
        String(switches['@'] ?? 'dd MMMM yyyy'),
      );
      break;
    case 'EDITTIME':
      result = String(Number(property(context, 'editMinutes')) || 0);
      break;
    case 'AUTHOR':
      result = property(context, 'author');
      break;
    case 'TITLE':
      result = property(context, 'title');
      break;
    case 'SUBJECT':
      result = property(context, 'subject');
      break;
    case 'KEYWORDS':
      result = property(context, 'keywords');
      break;
    case 'COMMENTS':
      result = property(context, 'comments');
      break;
    case 'LASTSAVEDBY':
      result = property(context, 'lastSavedBy');
      break;
    case 'REVNUM':
      result = property(context, 'revNum') || '1';
      break;
    case 'FILENAME':
      result = switches.p
        ? property(context, 'filePath') || property(context, 'filename')
        : property(context, 'filename');
      break;
    case 'TEMPLATE':
      result = switches.p
        ? property(context, 'templatePath') || property(context, 'template')
        : property(context, 'template');
      break;
    case 'FILESIZE': {
      const bytes = Number(property(context, 'fileSize')) || 0;
      result = String(
        switches.m ? Math.round(bytes / 1_048_576) : switches.k ? Math.round(bytes / 1024) : bytes,
      );
      break;
    }
    case 'DOCPROPERTY':
      result = property(context, resolveArg(args[0]));
      break;
    case 'INFO':
      result = property(context, resolveArg(args[0]).toLowerCase());
      break;
    case 'DOCVARIABLE':
      result = context.variables?.[resolveArg(args[0])] ?? '';
      break;
    case 'USERNAME':
      result = context.user?.name ?? '';
      break;
    case 'USERINITIALS':
      result = context.user?.initials ?? '';
      break;
    case 'USERADDRESS':
      result = context.user?.address ?? '';
      break;
    case 'NUMWORDS':
      result = String(context.counts?.words ?? 0);
      break;
    case 'NUMCHARS':
      result = String(context.counts?.chars ?? 0);
      break;
    case 'NUMPAGES':
      result = String(context.counts?.pages ?? 1);
      break;
    case 'SECTIONPAGES':
      result = String(context.counts?.sectionPages ?? context.counts?.pages ?? 1);
      break;
    case 'PAGE':
      result = String(context.page ?? 1);
      break;
    case 'SECTION':
      result = String(context.section ?? 1);
      break;
    case 'QUOTE':
      result = resolveArg(args.join(' '));
      break;
    case 'COMPARE':
      result = compareValues(resolveArg(args[0]), '=', resolveArg(args[1])) ? '1' : '0';
      break;
    case 'IF': {
      const [left, op, right, whenTrue, whenFalse] = args;
      result = compareValues(resolveArg(left), op ?? '=', resolveArg(right))
        ? resolveArg(whenTrue)
        : resolveArg(whenFalse);
      break;
    }
    case 'FORMULA':
      result = String(evaluateFormula(args[0] ?? '', context));
      break;
    case 'SYMBOL': {
      const code = resolveArg(args[0]);
      const value = code.toLowerCase().startsWith('0x') ? Number.parseInt(code, 16) : Number(code);
      result = Number.isFinite(value) && value > 0 ? String.fromCodePoint(value) : '';
      break;
    }
    case 'EQ':
      result = resolveArg(args.join(' '));
      break;
    case 'ADVANCE':
      result = '';
      break;
    case 'SET': {
      const bookmark = resolveArg(args[0]);
      if (bookmark) {
        context.bookmarks ??= {};
        context.bookmarks[bookmark] = { text: resolveArg(args.slice(1).join(' ')) };
      }
      result = '';
      break;
    }
    case 'ASK': {
      const bookmark = resolveArg(args[0]);
      const answer = context.answers?.[bookmark] ?? String(switches.d ?? '');
      if (bookmark) {
        context.bookmarks ??= {};
        context.bookmarks[bookmark] = { text: answer };
      }
      result = '';
      break;
    }
    case 'FILLIN': {
      const prompt = resolveArg(args[0]);
      result = context.answers?.[prompt] ?? String(switches.d ?? '');
      break;
    }
    case 'REF': {
      const bookmark = context.bookmarks?.[resolveArg(args[0])];
      if (!bookmark) result = 'Error! Reference source not found.';
      else if (switches.n || switches.r || switches.w)
        result = bookmark.paragraphNumber ?? bookmark.text;
      else if (switches.p) result = (bookmark.page ?? 1) < (context.page ?? 1) ? 'above' : 'below';
      else result = bookmark.text;
      break;
    }
    case 'PAGEREF': {
      const bookmark = context.bookmarks?.[resolveArg(args[0])];
      result = bookmark
        ? switches.p
          ? (bookmark.page ?? 1) < (context.page ?? 1)
            ? 'above'
            : 'below'
          : String(bookmark.page ?? 1)
        : 'Error! Reference source not found.';
      break;
    }
    case 'NOTEREF': {
      const bookmark = resolveArg(args[0]);
      const note = context.notes?.[bookmark];
      result = note === undefined ? 'Error! Reference source not found.' : String(note);
      break;
    }
    case 'STYLEREF':
      result = context.styleRefs?.[resolveArg(args[0])] ?? '';
      break;
    case 'HYPERLINK':
      result = resolveArg(args[1]) || resolveArg(args[0]);
      break;
    case 'AUTOTEXT':
      result = context.autoText?.[resolveArg(args[0])] ?? '';
      break;
    case 'AUTOTEXTLIST': {
      const style = String(switches.s ?? '');
      result = context.autoText?.[style] ?? Object.values(context.autoText ?? {})[0] ?? '';
      break;
    }
    case 'SEQ': {
      const id = resolveArg(args[0]) || 'Sequence';
      const key = `seq:${id.toLowerCase()}`;
      const value = switches.c
        ? (counters[key] ?? 0)
        : bump(key, switches.r !== undefined ? Number(switches.r) : undefined);
      result = switches.h ? '' : switches.s ? `${context.section ?? 1}-${value}` : String(value);
      break;
    }
    case 'LISTNUM': {
      const level = Number(switches.l ?? 1) || 1;
      const name2 = resolveArg(args[0]) || 'List';
      for (let deeper = level + 1; deeper <= 9; deeper += 1)
        counters[`list:${name2}:${deeper}`] = 0;
      const parts: number[] = [];
      for (let l = 1; l <= level; l += 1) {
        parts.push(l === level ? bump(`list:${name2}:${l}`) : counters[`list:${name2}:${l}`] || 1);
      }
      result = parts.join('.');
      break;
    }
    case 'AUTONUM':
      result = `${bump('autonum')}.`;
      break;
    case 'AUTONUMLGL':
      result = `${bump('autonumlgl')}.`;
      break;
    case 'AUTONUMOUT':
      result = String(bump('autonumout'));
      break;
    case 'BIDIOUTLINE':
      result = String(context.page ?? 1);
      break;
    case 'MERGEFIELD': {
      const value = context.mergeRecord?.[resolveArg(args[0])] ?? '';
      result = `${switches.b && value ? String(switches.b) : ''}${value}${switches.f && value ? String(switches.f) : ''}`;
      break;
    }
    case 'MERGEREC':
      result = String(context.mergeRecordNumber ?? 1);
      break;
    case 'MERGESEQ':
      result = String(context.mergeSequence ?? context.mergeRecordNumber ?? 1);
      break;
    case 'NEXTIF':
    case 'SKIPIF':
      result = '';
      break;
    case 'ADDRESSBLOCK': {
      const record = context.mergeRecord ?? {};
      const lines = [
        [record.FirstName, record.LastName].filter(Boolean).join(' ') || record.Name || '',
        record.Company ?? '',
        record.Address ?? record.Street ?? '',
        [record.PostalCode, record.City].filter(Boolean).join(' '),
        record.Country ?? '',
      ].filter(Boolean);
      result = lines.join('\n');
      break;
    }
    case 'GREETINGLINE': {
      const record = context.mergeRecord ?? {};
      const name2 =
        [record.FirstName, record.LastName].filter(Boolean).join(' ') || record.Name || '';
      result = name2 ? `Dear ${name2},` : String(switches.e ?? 'Dear Sir or Madam,');
      break;
    }
    case 'GOTOBUTTON':
      result = resolveArg(args.slice(1).join(' ')) || resolveArg(args[0]);
      break;
    case 'MACROBUTTON':
      result = resolveArg(args.slice(1).join(' ')) || resolveArg(args[0]);
      break;
    case 'FORMTEXT':
      result = context.answers?.[resolveArg(args[0])] ?? resolveArg(args[1]);
      break;
    case 'FORMCHECKBOX':
      result = context.answers?.[resolveArg(args[0])] === 'true' ? '☑' : '☐';
      break;
    case 'FORMDROPDOWN':
      result = context.answers?.[resolveArg(args[0])] ?? resolveArg(args[1]);
      break;
    case 'TOC':
    case 'INDEX':
    case 'TOA':
    case 'BIBLIOGRAPHY':
      result =
        context.generated?.[name.toLowerCase()] ?? `[${name}: generated by the References tab]`;
      break;
    case 'CITATION':
      result = context.generated?.citation ?? `[${resolveArg(args[0]) || 'Citation'}]`;
      break;
    default:
      result = '';
  }

  if (switches['#'] !== undefined && result.trim() !== '' && Number.isFinite(Number(result))) {
    result = formatNumericPicture(Number(result), String(switches['#']));
  }
  if (switches['*'] !== undefined) {
    result = applyGeneralFormat(result, String(switches['*']));
  }
  return result;
}
