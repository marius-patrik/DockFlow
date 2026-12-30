import type { ThemeVariable } from '@dockflow/lib/theme';
import type { ThemeVarClassification } from './types';

const ENUM_OPTIONS: [suffix: string, options: string[]][] = [
  ['-text-transform', ['none', 'uppercase', 'lowercase', 'capitalize']],
  ['-transform', ['none', 'uppercase', 'lowercase', 'capitalize']],
  ['-border-style', ['solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'none', 'hidden']],
  [
    '-align-self',
    ['auto', 'flex-start', 'center', 'flex-end', 'stretch', 'baseline', 'start', 'end'],
  ],
  [
    '-align',
    [
      'flex-start',
      'center',
      'flex-end',
      'space-between',
      'space-around',
      'space-evenly',
      'stretch',
      'start',
      'end',
    ],
  ],
  ['-display', ['inline-block', 'block', 'flex', 'inline-flex', 'grid', 'inline', 'none']],
  [
    '-font-weight',
    ['100', '200', '300', '400', '500', '600', '700', '800', '900', 'normal', 'bold'],
  ],
];

/**
 * Editor kind for a registered variable, derived from its registered
 * type + name conventions only (general mechanism; every profile's
 * values edit through the same controls).
 */
export function classifyThemeVar(variable: ThemeVariable): ThemeVarClassification {
  if (variable.type === 'color') return { kind: 'color' };
  if (variable.type === 'length') return { kind: 'length' };
  if (variable.type === 'number') return { kind: 'number' };
  if (variable.type === 'shadow' || variable.name.endsWith('-shadow')) return { kind: 'shadow' };
  if (variable.type === 'font') return { kind: 'font-stack' };
  if (variable.name === '--font-feature-settings') return { kind: 'font-features' };
  if (variable.name.includes('-ease-') || variable.name.endsWith('-easing')) {
    return { kind: 'easing' };
  }
  if (variable.name.endsWith('-filter')) return { kind: 'filter' };
  for (const [suffix, options] of ENUM_OPTIONS) {
    if (variable.name.endsWith(suffix)) return { kind: 'enum', options };
  }
  return { kind: 'length-expression' };
}
