import { cn } from 'cn';
import { Accessibility, Ban, CircleCheck, CircleX, EyeOff, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import {
  CAD_COLOUR_MAPS,
  CAD_KEYBOARD_HELP,
  HIGH_CONTRAST_VIEWPORT,
  nextListIndex,
  typeaheadIndex,
} from '@/lib/cad/accessibility';
import { accessibleCadTree } from '@/lib/cad/accessible-cad-tree';
import { cadTargetSizePx } from '@/lib/cad/cad-target-size-px';
import { colourMapLegend } from '@/lib/cad/colour-map-legend';
import { keyLabel } from '@/lib/cad/key-label';
import { normalizeCadAccessibility } from '@/lib/cad/normalize-cad-accessibility';
import { normalizeCadLocale } from '@/lib/cad/normalize-cad-locale';
import { normalizeCustomisation } from '@/lib/cad/normalize-customisation';
import { viewportContrastCheck } from '@/lib/cad/viewport-contrast-check';
import type { CadAccessibilityState, CadDesign } from '@/lib/cad-types';

/**
 * Accessibility sidebar section (Fusion parity §18 + §19 core):
 * announcements, high-contrast viewport, colour-vision-safe colour
 * maps with labelled legends, motion, large targets, text scale,
 * design/component/render alt text, the accessible browser tree +
 * timeline (roving tabindex, typeahead), keyboard reference and the
 * viewport contrast readout. Strings in i18next EN/CS/SK; formatting
 * follows the live UI language without a design reload.
 */

const selectClass =
  'h-7 w-full rounded-md border border-border bg-background px-1 text-xs focus-visible:outline-(length:--ring-width) focus-visible:outline-ring';

const STATE_ICONS: Record<string, typeof Ban> = {
  suppressed: Ban,
  hidden: EyeOff,
  error: CircleX,
  warning: TriangleAlert,
  conflicting: TriangleAlert,
  ok: CircleCheck,
};

export function AccessibilitySection({
  design,
  onChange,
  onSelectFeature,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
  onSelectFeature?: (featureId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = normalizeCadLocale(i18n.language);
  const state = normalizeCadAccessibility(design.accessibility);
  const prefs = state.prefs;
  const [focusIndex, setFocusIndex] = useState(0);
  const treeRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef('');

  const update = (next: CadAccessibilityState) =>
    onChange({ ...design, accessibility: normalizeCadAccessibility(next) });
  const updatePrefs = (patch: Partial<CadAccessibilityState['prefs']>) =>
    update({ ...state, prefs: { ...prefs, ...patch } });

  const targetPx = cadTargetSizePx(prefs, false);
  const tree = accessibleCadTree(design, locale);
  const legend = colourMapLegend(prefs.colourMap, 0, 100, 'MPa', locale);
  const customisation = normalizeCustomisation(design.customisation);
  const contrast = viewportContrastCheck(
    prefs.highContrastViewport
      ? HIGH_CONTRAST_VIEWPORT
      : {
          background: customisation.preferences.viewportBackground || '#20242B',
          edge: customisation.preferences.viewportEdgeColour || '#E8ECF2',
          face: '#8A94A6',
          highlight: '#F5C542',
          text: '#E8ECF2',
        },
  );

  const focusItem = (index: number) => {
    setFocusIndex(index);
    treeRef.current?.querySelector<HTMLElement>(`[data-tree-index="${index}"]`)?.focus();
  };

  const toggleRow = (label: string, checked: boolean, onToggle: (value: boolean) => void) => (
    <label className="flex items-center gap-2 text-xs" style={{ minHeight: targetPx }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onToggle(event.target.checked)}
        className="focus-visible:outline-(length:--ring-width) focus-visible:outline-ring"
      />
      <span>{label}</span>
    </label>
  );

  return (
    <div className="space-y-2" style={{ fontSize: `${prefs.textScale}rem` }}>
      <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <Accessibility className="size-3.5" /> {t('cadA11y.title')}
      </div>
      <p className="text-caption text-muted-foreground">{t('cadA11y.hint')}</p>

      {toggleRow(t('cadA11y.announce'), prefs.announce, (value) =>
        updatePrefs({ announce: value }),
      )}
      {toggleRow(t('cadA11y.highContrast'), prefs.highContrastViewport, (value) =>
        updatePrefs({ highContrastViewport: value }),
      )}
      {toggleRow(t('cadA11y.largeTargets'), prefs.largeTargets, (value) =>
        updatePrefs({ largeTargets: value }),
      )}

      <label className="block text-caption text-muted-foreground">
        {t('cadA11y.colourMap')}
        <select
          className={selectClass}
          value={prefs.colourMap}
          onChange={(event) =>
            updatePrefs({
              colourMap: event.target.value as CadAccessibilityState['prefs']['colourMap'],
            })
          }
        >
          {Object.entries(CAD_COLOUR_MAPS).map(([id, map]) => (
            <option key={id} value={id}>
              {map.label[locale]}
            </option>
          ))}
        </select>
      </label>
      <fieldset aria-label={t('cadA11y.legend')}>
        <div className="flex overflow-hidden rounded" aria-hidden="true">
          {legend.map((stop) => (
            <span
              key={stop.fraction}
              className="h-3 flex-1"
              style={{ backgroundColor: stop.colour }}
            />
          ))}
        </div>
        <ul className="mt-0.5 flex justify-between text-mini text-muted-foreground">
          {legend.map((stop) => (
            <li key={stop.fraction}>{stop.label}</li>
          ))}
        </ul>
      </fieldset>

      <label className="block text-caption text-muted-foreground">
        {t('cadA11y.motion')}
        <select
          className={selectClass}
          value={prefs.motion}
          onChange={(event) =>
            updatePrefs({ motion: event.target.value as CadAccessibilityState['prefs']['motion'] })
          }
        >
          <option value="system">{t('cadA11y.motionSystem')}</option>
          <option value="reduced">{t('cadA11y.motionReduced')}</option>
          <option value="full">{t('cadA11y.motionFull')}</option>
        </select>
      </label>

      <label className="block text-caption text-muted-foreground">
        {t('cadA11y.textScale')} — {Math.round(prefs.textScale * 100)}%
        <input
          type="range"
          min={1}
          max={1.5}
          step={0.125}
          value={prefs.textScale}
          onChange={(event) => updatePrefs({ textScale: Number(event.target.value) })}
          className="w-full focus-visible:outline-(length:--ring-width) focus-visible:outline-ring"
        />
      </label>

      <div className="text-caption text-muted-foreground">
        {t('cadA11y.contrast')}:{' '}
        {contrast.allPass ? t('cadA11y.contrastPass') : t('cadA11y.contrastFail')} (
        {contrast.entries.map((entry) => `${entry.role} ${entry.ratio.toFixed(1)}:1`).join(', ')})
      </div>

      <label htmlFor="cad-design-alt" className="block text-caption text-muted-foreground">
        {t('cadA11y.designAlt')}
        <Input
          id="cad-design-alt"
          value={state.designAltText}
          onChange={(event) => update({ ...state, designAltText: event.target.value })}
          className="h-7 text-xs"
        />
      </label>
      {(design.components ?? []).map((component) => (
        <label
          key={component.id}
          htmlFor={`cad-component-alt-${component.id}`}
          className="block text-caption text-muted-foreground"
        >
          {t('cadA11y.componentAlt')} — {component.name}
          <Input
            id={`cad-component-alt-${component.id}`}
            value={state.componentAltText[component.id] ?? ''}
            onChange={(event) =>
              update({
                ...state,
                componentAltText: {
                  ...state.componentAltText,
                  [component.id]: event.target.value,
                },
              })
            }
            className="h-7 text-xs"
          />
        </label>
      ))}
      {(design.renderGallery ?? []).map((entry) => (
        <label
          key={entry.id}
          htmlFor={`cad-render-alt-${entry.id}`}
          className="block text-caption text-muted-foreground"
        >
          {t('cadA11y.renderAlt')} — {entry.name}
          <Input
            id={`cad-render-alt-${entry.id}`}
            value={state.renderAltText[entry.id] ?? ''}
            onChange={(event) =>
              update({
                ...state,
                renderAltText: { ...state.renderAltText, [entry.id]: event.target.value },
              })
            }
            className="h-7 text-xs"
          />
        </label>
      ))}

      <div className="text-caption font-medium text-muted-foreground">{t('cadA11y.tree')}</div>
      <p className="text-caption text-muted-foreground">{t('cadA11y.treeHint')}</p>
      <div
        ref={treeRef}
        role="tree"
        aria-label={t('cadA11y.tree')}
        className="max-h-56 space-y-0.5 overflow-auto"
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            const item = tree[focusIndex];
            if (item?.kind === 'feature') onSelectFeature?.(item.id.slice('feature:'.length));
            return;
          }
          const next = nextListIndex(focusIndex, event.key, tree.length);
          if (next !== focusIndex) {
            event.preventDefault();
            focusItem(next);
            return;
          }
          if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
            typeahead.current += event.key;
            const found = typeaheadIndex(
              tree.map((item) => item.label),
              typeahead.current,
              focusIndex,
            );
            if (found >= 0) focusItem(found);
            window.setTimeout(() => {
              typeahead.current = '';
            }, 600);
          }
        }}
      >
        {tree.map((item, index) => {
          const StateIcon = item.state ? STATE_ICONS[item.state] : undefined;
          return (
            <div
              key={item.id}
              role="treeitem"
              aria-level={item.level}
              aria-posinset={item.posInSet}
              aria-setsize={item.setSize}
              aria-selected={index === focusIndex}
              data-highlight-active={index === focusIndex || undefined}
              aria-label={item.stateLabel ? `${item.label}, ${item.stateLabel}` : item.label}
              data-tree-index={index}
              tabIndex={index === focusIndex ? 0 : -1}
              onFocus={() => setFocusIndex(index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  setFocusIndex(index);
                  if (item.kind === 'feature') onSelectFeature?.(item.id.slice('feature:'.length));
                }
              }}
              onClick={() => {
                setFocusIndex(index);
                if (item.kind === 'feature') onSelectFeature?.(item.id.slice('feature:'.length));
              }}
              className={cn(
                'flex cursor-pointer items-center gap-1 rounded px-1 text-xs focus-visible:outline-(length:--ring-width) focus-visible:outline-ring',
                item.kind === 'group' && 'font-medium text-muted-foreground',
              )}
              style={{
                minHeight: targetPx,
                paddingInlineStart: `${(item.level - 1) * 12 + 4}px`,
              }}
            >
              {StateIcon && <StateIcon className="size-3.5 shrink-0" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.stateLabel && (
                <span className="text-mini text-muted-foreground">{item.stateLabel}</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="text-caption font-medium text-muted-foreground">{t('cadA11y.keyboard')}</div>
      <ul className="space-y-0.5 text-caption text-muted-foreground">
        {CAD_KEYBOARD_HELP.map((entry) => (
          <li key={entry.keys} className="flex gap-2">
            <kbd className="shrink-0 rounded border border-border px-1 font-mono text-mini">
              {entry.keys.split('/').map(keyLabel).join(' / ')}
            </kbd>
            <span>{entry.action[locale]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
