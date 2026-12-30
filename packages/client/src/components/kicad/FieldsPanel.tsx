import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { bulkEditFields } from '@/lib/kicad/bulk-edit-fields';
import { fieldsTable } from '@/lib/kicad/fields-table';
import { groupSymbols } from '@/lib/kicad/group-symbols';
import { normalizeVariants } from '@/lib/kicad/normalize-variants';
import type { Schematic } from '@/lib/kicad/schematic';
import { type AssemblyVariant, BOM_PRESETS, type BomPresetId } from '@/lib/kicad/schematic-fields';
import { supplierLinks } from '@/lib/kicad/supplier-links';
import { variantBomFile } from '@/lib/kicad/variant-bom-file';
import { variantSummary } from '@/lib/kicad/variant-summary';
import { withSymbolField } from '@/lib/kicad/with-symbol-field';

/**
 * Fields & BOM sub-editor (slice 22, §2): spreadsheet over all symbols
 * (standard + custom fields, DNP/in-BOM flags), bulk + regex field
 * editing, grouping readout, named assembly variants with per-reference
 * overrides persisted per account, preset BOM download (KiCad/JLCPCB/
 * PCBWay/assembly/procurement, variant-aware) and supplier links.
 */
export function FieldsPanel({
  schematic,
  onChange,
  accountKey,
}: {
  schematic: Schematic;
  onChange: (schematic: Schematic) => void;
  accountKey: string;
}) {
  const [variants, setVariants] = useState<AssemblyVariant[]>([]);
  const [activeVariant, setActiveVariant] = useState('');
  const [newVariant, setNewVariant] = useState('');
  const [preset, setPreset] = useState<BomPresetId>('kicad');
  const [bulkField, setBulkField] = useState('Value');
  const [bulkFind, setBulkFind] = useState('');
  const [bulkValue, setBulkValue] = useState('');
  const [newField, setNewField] = useState('');
  const [variantSubmitted, setVariantSubmitted] = useState(false);
  const [fieldSubmitted, setFieldSubmitted] = useState(false);
  const { t } = useTranslation();
  const [selectedRef, setSelectedRef] = useState('');
  const [message, setMessage] = useState('');
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (loadedFor.current === accountKey) return;
    loadedFor.current = accountKey;
    try {
      const raw = readScopedMirror(`dockflow-kicad-variants-${accountKey}`);
      if (raw) setVariants(normalizeVariants(JSON.parse(raw)));
    } catch {
      // Corrupt persisted variants fall back to none.
    }
  }, [accountKey]);

  const saveVariants = (next: AssemblyVariant[]) => {
    const normalized = normalizeVariants(next);
    setVariants(normalized);
    try {
      writeScopedMirror(`dockflow-kicad-variants-${accountKey}`, JSON.stringify(normalized));
    } catch {
      // Storage full/blocked: variants still apply for the session.
    }
  };

  const variant = variants.find((candidate) => candidate.name === activeVariant);
  const { columns, rows } = useMemo(() => fieldsTable(schematic), [schematic]);
  const groups = useMemo(() => groupSymbols(schematic), [schematic]);
  const summary = useMemo(
    () => (variant ? variantSummary(schematic, variant) : undefined),
    [schematic, variant],
  );
  const variantName = newVariant.trim();
  const variantDuplicate = variants.some(
    (candidate) => candidate.name.toLowerCase() === variantName.toLowerCase(),
  );
  const variantErrors = variantSubmitted
    ? collectFormErrors([
        {
          fieldId: 'kicad-variant-name',
          label: 'New variant name',
          message: !variantName
            ? t('formFieldRequired')
            : variantDuplicate
              ? `A variant named “${variantName}” already exists.`
              : null,
        },
      ])
    : [];
  const submitVariant = () => {
    setVariantSubmitted(true);
    if (!variantName || variantDuplicate) {
      focusFormField('kicad-variant-name');
      return;
    }
    saveVariants([...variants, { name: variantName, overrides: {} }]);
    setActiveVariant(variantName);
    setNewVariant('');
    setVariantSubmitted(false);
  };
  const fieldName = newField.trim();
  const fieldDuplicate = columns.some((column) => column.toLowerCase() === fieldName.toLowerCase());
  const fieldErrors = fieldSubmitted
    ? collectFormErrors([
        {
          fieldId: 'kicad-field-name',
          label: 'New field name',
          message: !fieldName
            ? t('formFieldRequired')
            : fieldDuplicate
              ? `A field column named “${fieldName}” already exists.`
              : null,
        },
      ])
    : [];
  const submitField = () => {
    setFieldSubmitted(true);
    if (!fieldName || fieldDuplicate) {
      focusFormField('kicad-field-name');
      return;
    }
    const result = bulkEditFields(schematic, [{ field: fieldName, value: '—' }]);
    onChange(result.schematic);
    setNewField('');
    setFieldSubmitted(false);
    setMessage(`Field added to ${result.changes.length} symbol(s); edit values in the table`);
  };
  const selected = schematic.symbols.find((symbol) => symbol.reference === selectedRef);
  const links = selected ? supplierLinks(selected) : [];

  const commitCell = (uuid: string, field: string, value: string) => {
    onChange({
      ...schematic,
      symbols: schematic.symbols.map((symbol) =>
        symbol.uuid === uuid ? withSymbolField(symbol, field, value) : symbol,
      ),
    });
  };
  const toggleFlag = (uuid: string, flag: 'dnp' | 'inBom', value: boolean) => {
    onChange({
      ...schematic,
      symbols: schematic.symbols.map((symbol) => {
        if (symbol.uuid !== uuid) return symbol;
        const next = { ...symbol };
        if (flag === 'dnp') {
          if (value) next.dnp = true;
          else delete next.dnp;
        } else if (value) delete next.inBom;
        else next.inBom = false;
        return next;
      }),
    });
  };
  const downloadBom = () => {
    const file = variantBomFile(schematic, {
      preset,
      ...(variant ? { variant } : {}),
    });
    const url = URL.createObjectURL(new Blob([file.content], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.filename;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage(
      `${file.filename}: ${file.rows.length} lines${file.dnp.length ? `, DNP ${file.dnp.join(', ')}` : ''}`,
    );
  };
  const setOverride = (patch: { dnp?: boolean; value?: string }) => {
    if (!variant || !selected) return;
    saveVariants(
      variants.map((candidate) =>
        candidate.name === variant.name
          ? {
              ...candidate,
              overrides: {
                ...candidate.overrides,
                [selected.reference]: { ...candidate.overrides[selected.reference], ...patch },
              },
            }
          : candidate,
      ),
    );
  };

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Variant</span>
        <select
          aria-label="Active variant"
          className="h-8 rounded-md border bg-background px-2"
          value={activeVariant}
          onChange={(event) => setActiveVariant(event.target.value)}
        >
          <option value="">Base design</option>
          {variants.map((candidate) => (
            <option key={candidate.name} value={candidate.name}>
              {candidate.name}
            </option>
          ))}
        </select>
        <span className="grid gap-1">
          <label htmlFor="kicad-variant-name" className="text-xs text-muted-foreground">
            New variant name
            <RequiredMark />
          </label>
          <Input
            id="kicad-variant-name"
            className="h-8 w-36"
            placeholder="e.g. Assembly A"
            aria-required="true"
            aria-invalid={variantErrors.length > 0}
            aria-describedby={variantErrors.length ? 'kicad-variant-name-error' : undefined}
            value={newVariant}
            onChange={(event) => setNewVariant(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitVariant();
            }}
          />
          {variantErrors.length > 0 && (
            <span id="kicad-variant-name-error" className="text-xs text-destructive">
              {variantErrors[0]?.message}
            </span>
          )}
        </span>
        <Button size="sm" variant="outline" onClick={submitVariant}>
          Add variant
        </Button>
        {variant && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              saveVariants(variants.filter((candidate) => candidate.name !== variant.name));
              setActiveVariant('');
            }}
          >
            Delete variant
          </Button>
        )}
        <span
          className="mx-1 h-5 w-(--menu-separator-height) shrink-0 self-center bg-(--menu-separator-color)"
          aria-hidden
        />
        <select
          aria-label="BOM preset"
          className="h-8 rounded-md border bg-background px-2"
          value={preset}
          onChange={(event) => setPreset(event.target.value as BomPresetId)}
        >
          {BOM_PRESETS.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.label}
            </option>
          ))}
        </select>
        <Button size="sm" onClick={downloadBom}>
          Download BOM{variant ? ` (${variant.name})` : ''}
        </Button>
      </div>
      <FormErrorSummary errors={variantErrors} />
      {summary && (
        <p className="text-xs text-muted-foreground">
          {summary.name}: {summary.populated} populated
          {summary.dnp.length ? `, DNP ${summary.dnp.join(', ')}` : ', no DNP'}
          {summary.changedValues.length
            ? `, value changes ${summary.changedValues
                .map((change) => `${change.reference} ${change.from}→${change.to}`)
                .join(', ')}`
            : ''}
          {summary.unknownReferences.length
            ? `, unknown references ${summary.unknownReferences.join(', ')}`
            : ''}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Bulk edit</span>
        <select
          aria-label="Bulk edit field"
          className="h-8 rounded-md border bg-background px-2"
          value={bulkField}
          onChange={(event) => setBulkField(event.target.value)}
        >
          {columns.map((column) => (
            <option key={column} value={column}>
              {column}
            </option>
          ))}
        </select>
        <Input
          className="h-8 w-40"
          placeholder="Find (regex, optional)"
          aria-label="Bulk edit find regex"
          value={bulkFind}
          onChange={(event) => setBulkFind(event.target.value)}
        />
        <Input
          className="h-8 w-40"
          placeholder={bulkFind ? 'Replace ($1, $&)' : 'New value'}
          aria-label="Bulk edit value"
          value={bulkValue}
          onChange={(event) => setBulkValue(event.target.value)}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            try {
              const result = bulkEditFields(schematic, [
                {
                  field: bulkField,
                  value: bulkValue,
                  ...(bulkFind ? { find: bulkFind } : {}),
                },
              ]);
              onChange(result.schematic);
              setMessage(`${result.changes.length} field(s) changed`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : String(error));
            }
          }}
        >
          Apply to all
        </Button>
        <span className="grid gap-1">
          <label htmlFor="kicad-field-name" className="text-xs text-muted-foreground">
            New field name
            <RequiredMark />
          </label>
          <Input
            id="kicad-field-name"
            className="h-8 w-36"
            placeholder="e.g. MPN"
            aria-required="true"
            aria-invalid={fieldErrors.length > 0}
            aria-describedby={fieldErrors.length ? 'kicad-field-name-error' : undefined}
            value={newField}
            onChange={(event) => setNewField(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitField();
            }}
          />
          {fieldErrors.length > 0 && (
            <span id="kicad-field-name-error" className="text-xs text-destructive">
              {fieldErrors[0]?.message}
            </span>
          )}
        </span>
        <Button size="sm" variant="outline" onClick={submitField}>
          Add field column
        </Button>
      </div>
      <FormErrorSummary errors={fieldErrors} />
      {message && <p className="text-xs text-muted-foreground">{message}</p>}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b bg-muted/50">
              {columns.map((column) => (
                <th key={column} className="px-2 py-1 font-medium">
                  {column}
                </th>
              ))}
              <th className="px-2 py-1 font-medium">DNP</th>
              <th className="px-2 py-1 font-medium">In BOM</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.uuid}
                aria-current={selectedRef === row.reference || undefined}
                data-highlight-active={selectedRef === row.reference || undefined}
                onClick={() => setSelectedRef(row.reference)}
              >
                {columns.map((column) => (
                  <td key={column} className="px-1 py-0.5">
                    <Input
                      className="h-7 min-w-20 border-transparent bg-transparent px-1 shadow-none"
                      aria-label={`${row.reference} ${column}`}
                      defaultValue={row.values[column] ?? ''}
                      key={`${row.uuid}-${column}-${row.values[column] ?? ''}`}
                      onBlur={(event) => {
                        if (event.target.value !== (row.values[column] ?? '')) {
                          commitCell(row.uuid, column, event.target.value);
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                      }}
                    />
                  </td>
                ))}
                <td className="px-2">
                  <input
                    type="checkbox"
                    aria-label={`${row.reference} do not populate`}
                    checked={row.dnp}
                    onChange={(event) => toggleFlag(row.uuid, 'dnp', event.target.checked)}
                  />
                </td>
                <td className="px-2">
                  <input
                    type="checkbox"
                    aria-label={`${row.reference} in BOM`}
                    checked={row.inBom}
                    onChange={(event) => toggleFlag(row.uuid, 'inBom', event.target.checked)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="p-3 text-muted-foreground">
            No symbols yet — place symbols in the Schematic tab, then edit their fields here.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
        <span>
          Groups (Value+Footprint):{' '}
          {groups.map((group) => `${group.values.Value} ×${group.quantity}`).join(' · ') || '—'}
        </span>
        {selected && (
          <span>
            {selected.reference}:{' '}
            {links.length
              ? links.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="me-2 underline"
                  >
                    {link.label}
                  </a>
                ))
              : 'no datasheet/MPN links'}
          </span>
        )}
      </div>
      {variant && selected && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium">
            {variant.name} override for {selected.reference}:
          </span>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={variant.overrides[selected.reference]?.dnp ?? selected.dnp ?? false}
              onChange={(event) => setOverride({ dnp: event.target.checked })}
            />
            DNP in this variant
          </label>
          <Input
            className="h-7 w-32"
            placeholder={`Value (base ${selected.value})`}
            aria-label="Variant value override"
            defaultValue={variant.overrides[selected.reference]?.value ?? ''}
            key={`${variant.name}-${selected.reference}`}
            onBlur={(event) => {
              if (event.target.value) setOverride({ value: event.target.value });
            }}
          />
        </div>
      )}
    </div>
  );
}
