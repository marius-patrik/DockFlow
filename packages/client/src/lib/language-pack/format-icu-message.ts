/**
 * ICU MessageFormat formatter (PLAN row 75): renders a parsed pattern with
 * Intl plural rules / number / date formatting for the pack locale.
 * Configurable missing-value behaviour (`general.icuMissingValue`):
 * throw (fail-closed default for shipped packs), keep the placeholder,
 * or render empty. Plain strings remain the fallback everywhere else.
 * Form follows function.
 */

import { type IcuNode, parseIcuMessage } from './parse-icu-message';

export type IcuMissingValue = 'throw' | 'keep' | 'empty';

export interface FormatIcuOptions {
  missingValue?: IcuMissingValue;
}

export type IcuValues = Record<string, string | number | Date | boolean | null | undefined>;

function numberFormat(locale: string, style: string | null): Intl.NumberFormat {
  if (!style || style === 'decimal') return new Intl.NumberFormat(locale);
  if (style === 'integer') return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  if (style === 'percent') return new Intl.NumberFormat(locale, { style: 'percent' });
  if (style.startsWith('currency:')) {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: style.slice('currency:'.length).trim().toUpperCase(),
    });
  }
  if (style.startsWith('unit:')) {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: style.slice('unit:'.length).trim(),
    });
  }
  // ICU skeleton subset: ::compact-short, ::percent etc. map to Intl options.
  if (style.includes('compact')) {
    return new Intl.NumberFormat(locale, { notation: 'compact' });
  }
  return new Intl.NumberFormat(locale);
}

function dateFormat(
  locale: string,
  kind: 'date' | 'time',
  style: string | null,
): Intl.DateTimeFormat {
  const named = style === 'short' || style === 'medium' || style === 'long' || style === 'full';
  return new Intl.DateTimeFormat(
    locale,
    kind === 'date'
      ? { dateStyle: named ? (style as 'short') : 'medium' }
      : { timeStyle: named ? (style as 'short') : 'medium' },
  );
}

interface RenderState {
  locale: string;
  values: IcuValues;
  missing: IcuMissingValue;
  /** Innermost plural number for `#`, already offset-adjusted. */
  pound: number | null;
}

function valueFor(state: RenderState, name: string): string | number | Date | boolean | null {
  const value = state.values[name];
  if (value === undefined || value === null) {
    if (state.missing === 'throw') throw new Error(`ICU value "${name}" is missing`);
    return null;
  }
  return value;
}

function renderNodes(nodes: IcuNode[], state: RenderState): string {
  let out = '';
  for (const node of nodes) {
    switch (node.kind) {
      case 'text':
        out += node.value;
        break;
      case 'pound':
        out += state.pound === null ? '#' : new Intl.NumberFormat(state.locale).format(state.pound);
        break;
      case 'argument': {
        const value = valueFor(state, node.name);
        out +=
          value === null
            ? state.missing === 'keep'
              ? `{${node.name}}`
              : ''
            : value instanceof Date
              ? dateFormat(state.locale, 'date', null).format(value)
              : typeof value === 'number'
                ? new Intl.NumberFormat(state.locale).format(value)
                : String(value);
        break;
      }
      case 'number': {
        const value = valueFor(state, node.name);
        out +=
          value === null
            ? state.missing === 'keep'
              ? `{${node.name}}`
              : ''
            : numberFormat(state.locale, node.style).format(Number(value));
        break;
      }
      case 'date':
      case 'time': {
        const value = valueFor(state, node.name);
        out +=
          value === null
            ? state.missing === 'keep'
              ? `{${node.name}}`
              : ''
            : dateFormat(state.locale, node.kind, node.style).format(
                value instanceof Date ? value : new Date(value as string | number),
              );
        break;
      }
      case 'select': {
        const value = valueFor(state, node.name);
        const key = value === null ? 'other' : String(value);
        const option =
          node.options.find((entry) => entry.selector === key) ??
          node.options.find((entry) => entry.selector === 'other');
        out += option ? renderNodes(option.message, state) : '';
        break;
      }
      case 'plural':
      case 'selectordinal': {
        const value = valueFor(state, node.name);
        const raw = value === null ? 0 : Number(value);
        const adjusted = raw - node.offset;
        const explicit = node.options.find((entry) => entry.selector === `=${raw}`);
        const category = new Intl.PluralRules(state.locale, {
          type: node.kind === 'plural' ? 'cardinal' : 'ordinal',
        }).select(adjusted);
        const option =
          explicit ??
          node.options.find((entry) => entry.selector === category) ??
          node.options.find((entry) => entry.selector === 'other');
        out += option ? renderNodes(option.message, { ...state, pound: adjusted }) : '';
        break;
      }
    }
  }
  return out;
}

/** Format one ICU MessageFormat pattern for `locale` with `values`. */
export function formatIcuMessage(
  pattern: string,
  locale: string,
  values: IcuValues = {},
  options: FormatIcuOptions = {},
): string {
  return renderNodes(parseIcuMessage(pattern), {
    locale,
    values,
    missing: options.missingValue ?? 'throw',
    pound: null,
  });
}
