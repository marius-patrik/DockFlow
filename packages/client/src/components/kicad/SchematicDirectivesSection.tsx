import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { autoPlaceRemainingUnits } from '@/lib/kicad/auto-place-remaining-units';
import { clearPinSwaps } from '@/lib/kicad/clear-pin-swaps';
import { directiveInventory } from '@/lib/kicad/directive-inventory';
import { netClassAssignments } from '@/lib/kicad/net-class-assignments';
import { placeNetClassDirective } from '@/lib/kicad/place-net-class-directive';
import { removeNetClassDirective } from '@/lib/kicad/remove-net-class-directive';
import type { Schematic } from '@/lib/kicad/schematic';
import { swapPins } from '@/lib/kicad/swap-pins';
import { swappablePinGroups } from '@/lib/kicad/swappable-pin-groups';

interface Props {
  schematic: Schematic;
  selectedUuid: string | null;
  onCommit: (label: string, schematic: Schematic) => void;
}

const inputClass = 'w-full rounded border bg-background px-1 py-0.5';

/**
 * Pins & directives section (slice 38): pin swapping within the
 * selected unit, auto-placement of remaining package units, net-class
 * directive labels with custom rule parameters, assignment table and
 * SPICE-vs-net directive inventory.
 */
export function SchematicDirectivesSection(props: Props) {
  const { t } = useTranslation();
  const { schematic, selectedUuid, onCommit } = props;
  const [notice, setNotice] = useState('');
  const [pinA, setPinA] = useState('');
  const [pinB, setPinB] = useState('');
  const [netClass, setNetClass] = useState('Power');
  const [clearance, setClearance] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const [priority, setPriority] = useState(0);

  const selected = schematic.symbols.find((symbol) => symbol.uuid === selectedUuid) ?? null;
  const groups = useMemo(
    () => (selectedUuid ? swappablePinGroups(schematic, selectedUuid) : []),
    [schematic, selectedUuid],
  );
  const assignments = useMemo(() => netClassAssignments(schematic), [schematic]);
  const inventory = useMemo(() => directiveInventory(schematic), [schematic]);
  const assigned = assignments.filter((entry) => entry.netClass);

  const apply = (label: string, result: { schematic: Schematic; message: string }) => {
    setNotice(result.message);
    if (result.schematic !== schematic) onCommit(label, result.schematic);
  };

  return (
    <section className="flex flex-col gap-1.5 text-xs">
      <h3 className="font-medium">{t('kicadDirectives.title')}</h3>
      {selected ? (
        <>
          <p className="text-muted-foreground">
            {selected.reference} · {selected.libId}
            {selected.pinSwaps
              ? ` · ${Object.entries(selected.pinSwaps)
                  .map(([from, to]) => `${from}→${to}`)
                  .join(', ')}`
              : ''}
          </p>
          {groups.map((group) => (
            <p key={group.electricalType} className="text-muted-foreground">
              {group.electricalType}:{' '}
              {group.pins
                .map((pin) =>
                  pin.effectiveNumber === pin.number
                    ? pin.number
                    : `${pin.number}→${pin.effectiveNumber}`,
                )
                .join(', ')}
            </p>
          ))}
          <div className="flex gap-1">
            <input
              className={inputClass}
              value={pinA}
              onChange={(event) => setPinA(event.target.value)}
              placeholder={t('kicadDirectives.pinA')}
              aria-label={t('kicadDirectives.pinA')}
            />
            <input
              className={inputClass}
              value={pinB}
              onChange={(event) => setPinB(event.target.value)}
              placeholder={t('kicadDirectives.pinB')}
              aria-label={t('kicadDirectives.pinB')}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                selectedUuid &&
                apply('Swap pins', swapPins(schematic, selectedUuid, pinA.trim(), pinB.trim()))
              }
            >
              {t('kicadDirectives.swapPins')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                selectedUuid && apply('Clear pin swaps', clearPinSwaps(schematic, selectedUuid))
              }
            >
              {t('kicadDirectives.clearSwaps')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                apply(
                  'Auto-place units',
                  autoPlaceRemainingUnits(schematic, selected.reference, { columns: 2 }),
                )
              }
            >
              {t('kicadDirectives.autoPlaceUnits')}
            </Button>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">{t('kicadDirectives.selectSymbol')}</p>
      )}

      <label className="flex flex-col gap-0.5">
        {t('kicadDirectives.netClass')}
        <input
          className={inputClass}
          value={netClass}
          onChange={(event) => setNetClass(event.target.value)}
        />
      </label>
      <div className="grid grid-cols-3 gap-1">
        <div className="flex flex-col gap-0.5">
          <span>{t('kicadDirectives.clearance')}</span>
          <NumericInput id="kicad-directive-clearance" value={clearance} onChange={setClearance} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span>{t('kicadDirectives.trackWidth')}</span>
          <NumericInput
            id="kicad-directive-track-width"
            value={trackWidth}
            onChange={setTrackWidth}
          />
        </div>
        <div className="flex flex-col gap-0.5">
          <span>{t('kicadDirectives.priority')}</span>
          <NumericInput id="kicad-directive-priority" value={priority} onChange={setPriority} />
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          const anchor = selected ?? schematic.symbols[0];
          const number = (value: number) => (value !== 0 ? value : undefined);
          apply(
            'Place net-class directive',
            placeNetClassDirective(schematic, {
              x: anchor?.x ?? 25.4,
              y: (anchor?.y ?? 25.4) - 3.81,
              netClass,
              ruleParams: {
                clearance: number(clearance),
                trackWidth: number(trackWidth),
                priority: number(priority),
              },
            }),
          );
        }}
      >
        {t('kicadDirectives.placeDirective')}
      </Button>

      {assigned.map((entry) => (
        <p key={entry.net} className="text-muted-foreground">
          {entry.net} → {entry.netClass}
          {entry.conflicts.length
            ? ` (${t('kicadDirectives.conflict')}: ${entry.conflicts.join(', ')})`
            : ''}
        </p>
      ))}
      {inventory.netClassDirectives.map((directive) => (
        <div key={directive.uuid} className="flex items-center justify-between gap-1">
          <span>
            {directive.netClass}
            {directive.net ? ` · ${directive.net}` : ''}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              apply('Remove directive', removeNetClassDirective(schematic, directive.uuid))
            }
          >
            {t('kicadDirectives.remove')}
          </Button>
        </div>
      ))}
      <p className="text-muted-foreground">
        {t('kicadDirectives.spiceCount', { count: inventory.spiceDirectives.length })} ·{' '}
        {t('kicadDirectives.textCount', { count: inventory.plainTexts.length })}
      </p>
      {inventory.spiceDirectives.map((directive) => (
        <p key={directive.uuid} className="font-mono text-muted-foreground">
          {directive.text}
        </p>
      ))}
      {notice ? <p role="status">{notice}</p> : null}
    </section>
  );
}
