import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseSchematic, type Schematic } from '../../functions/schematic';
import {
  addSheet,
  addSheetPin,
  annotateInstances,
  createSheetFromSelection,
  hierarchyIssues,
  importSheet,
  intersheetRefs,
  removeSheet,
  removeSheetPin,
  renameSheetPin,
  reorderSheetPins,
  type SheetTreeNode,
  sheetTree,
  syncSheetPins,
  updateSheet,
} from '../../functions/schematic-hierarchy';
import { schematicHierarchyFormErrors } from '../../functions/schematic-hierarchy-form-errors';
import { HierarchyRequiredField } from './hierarchy-required-field';

interface Props {
  /** Sheet currently being edited. */
  schematic: Schematic;
  /** Whole hierarchy folded back to the root document. */
  root: Schematic;
  breadcrumb: string[];
  selectedSymbolUuids: string[];
  onCommit: (label: string, next: Schematic) => void;
  onEnter: (sheetUuid: string) => void;
  onLeave: (depth: number) => void;
}

function TreeRows({
  node,
  currentSheetUuids,
  onEnter,
}: {
  node: SheetTreeNode;
  currentSheetUuids: Set<string>;
  onEnter: (sheetUuid: string) => void;
}) {
  return (
    <>
      <div
        className="flex items-center justify-between gap-1"
        style={{ paddingInlineStart: node.depth * 12 }}
      >
        <span className="truncate">
          {node.name}
          <span className="text-muted-foreground">
            {' '}
            · {node.file}
            {node.page ? ` · p.${node.page}` : ''}
            {node.reused ? ' · reused' : ''}
            {node.missing ? ' · missing' : ''} · {node.symbolCount} symbols
          </span>
        </span>
        {node.sheetUuid && currentSheetUuids.has(node.sheetUuid) && (
          <Button size="sm" variant="ghost" onClick={() => onEnter(node.sheetUuid as string)}>
            Enter
          </Button>
        )}
      </div>
      {node.children.map((child) => (
        <TreeRows
          key={child.path}
          node={child}
          currentSheetUuids={currentSheetUuids}
          onEnter={onEnter}
        />
      ))}
    </>
  );
}

/**
 * Schematic hierarchy section (slice 29): sheet navigator tree with
 * search, breadcrumb enter/leave, sheet creation (blank, from
 * selection, import file), sheet properties, sheet-pin management with
 * label synchronisation, intersheet references and hierarchy issues.
 * All operations run the shared schematic-hierarchy engine.
 */
export function SchematicHierarchySection(props: Props) {
  const { schematic, root } = props;
  const [search, setSearch] = useState('');
  const [sheetName, setSheetName] = useState('');
  const [selectedSheetUuid, setSelectedSheetUuid] = useState<string | null>(null);
  const [pinName, setPinName] = useState('');
  const [sheetSubmitted, setSheetSubmitted] = useState(false);
  const [selectionSubmitted, setSelectionSubmitted] = useState(false);
  const [pinSubmitted, setPinSubmitted] = useState(false);
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const tree = useMemo(() => sheetTree(root, search), [root, search]);
  const issues = useMemo(() => hierarchyIssues(root), [root]);
  const refs = useMemo(() => intersheetRefs(root), [root]);
  const selectedSheet =
    schematic.sheets.find((sheet) => sheet.uuid === selectedSheetUuid) ?? schematic.sheets[0];

  const run = (label: string, action: () => Schematic) => {
    try {
      props.onCommit(label, action());
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const formValues = {
    sheetName,
    selectedSymbolCount: props.selectedSymbolUuids.length,
    pinName,
  };
  const formMessages = {
    required: t('formFieldRequired'),
    sheetName: 'New sheet name',
    sheetFromSelection: 'Sheet from selection',
    selectSymbolsFirst: t('kicadSheetSelectSymbolsFirst'),
    pinName: 'New sheet pin name',
  };
  const sheetErrors = sheetSubmitted
    ? schematicHierarchyFormErrors('sheet', formValues, formMessages)
    : [];
  const selectionErrors = selectionSubmitted
    ? schematicHierarchyFormErrors('sheetFromSelection', formValues, formMessages)
    : [];
  const pinErrors = pinSubmitted
    ? schematicHierarchyFormErrors('pin', formValues, formMessages)
    : [];

  const addSheetSubmit = () => {
    setSheetSubmitted(true);
    if (!sheetName.trim()) {
      focusFormField('kicad-sheet-name');
      return;
    }
    run(`Add sheet ${sheetName.trim()}`, () => addSheet(schematic, { name: sheetName }).schematic);
    setSheetName('');
    setSheetSubmitted(false);
    setSelectionSubmitted(false);
  };

  const sheetFromSelectionSubmit = () => {
    setSelectionSubmitted(true);
    if (!sheetName.trim() || props.selectedSymbolUuids.length === 0) {
      focusFormField('kicad-sheet-name');
      return;
    }
    run(
      `Create sheet ${sheetName.trim()} from selection`,
      () => createSheetFromSelection(schematic, props.selectedSymbolUuids, sheetName).schematic,
    );
    setSheetName('');
    setSheetSubmitted(false);
    setSelectionSubmitted(false);
  };

  const addPinSubmit = () => {
    if (!selectedSheet) return;
    setPinSubmitted(true);
    if (!pinName.trim()) {
      focusFormField('kicad-sheet-pin-name');
      return;
    }
    run(
      `Add pin ${pinName.trim()}`,
      () => addSheetPin(schematic, selectedSheet.uuid, { name: pinName }).schematic,
    );
    setPinName('');
    setPinSubmitted(false);
  };

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <p className="font-medium">Hierarchy</p>
      <nav aria-label="Sheet breadcrumb" className="flex flex-wrap items-center gap-1">
        {props.breadcrumb.map((name, index) => (
          <span
            key={props.breadcrumb.slice(0, index + 1).join('/')}
            className="flex items-center gap-1"
          >
            {index > 0 && <span className="text-muted-foreground">/</span>}
            <Button
              size="sm"
              variant={index === props.breadcrumb.length - 1 ? 'default' : 'ghost'}
              onClick={() => props.onLeave(index)}
            >
              {name}
            </Button>
          </span>
        ))}
      </nav>
      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search sheets"
        aria-label="Search sheets"
        className="h-7"
      />
      <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
        <TreeRows
          node={tree}
          currentSheetUuids={new Set(schematic.sheets.map((sheet) => sheet.uuid))}
          onEnter={props.onEnter}
        />
      </div>
      <HierarchyRequiredField
        id="kicad-sheet-name"
        label="New sheet name"
        value={sheetName}
        placeholder="e.g. Power"
        errors={sheetErrors.length > 0 ? sheetErrors : selectionErrors}
        onChange={setSheetName}
        onEnter={addSheetSubmit}
      />
      <FormErrorSummary errors={sheetErrors} />
      <FormErrorSummary errors={selectionErrors} />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={addSheetSubmit}>
          Add sheet
        </Button>
        <Button size="sm" variant="outline" onClick={sheetFromSelectionSubmit}>
          Sheet from selection
        </Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          Import sheet file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".kicad_sch"
          className="hidden"
          aria-label="Import sheet file"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            const text = await file.text();
            run(
              `Import sheet ${file.name}`,
              () =>
                importSheet(
                  schematic,
                  parseSchematic(text),
                  sheetName.trim() || file.name.replace(/\.kicad_sch$/, ''),
                  file.name,
                ).schematic,
            );
          }}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => run('Annotate sheet instances', () => annotateInstances(schematic))}
        >
          Annotate instances
        </Button>
      </div>
      {selectedSheet && (
        <>
          <label className="flex items-center justify-between gap-2">
            Sheet
            <ChoiceSelect
              className="h-7 rounded-md border bg-background px-1"
              value={selectedSheet.uuid}
              onValueChange={(event) => setSelectedSheetUuid(event)}
            >
              {schematic.sheets.map((sheet) => (
                <option key={sheet.uuid} value={sheet.uuid}>
                  {sheet.name}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <div className="flex items-center justify-between gap-2">
            <span>Name</span>
            <Input
              className="h-7 w-32"
              value={selectedSheet.name}
              aria-label="Sheet name"
              onChange={(event) =>
                run('Rename sheet', () =>
                  updateSheet(schematic, selectedSheet.uuid, { name: event.target.value }),
                )
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>File</span>
            <Input
              className="h-7 w-32"
              value={selectedSheet.file}
              aria-label="Sheet file"
              onChange={(event) =>
                run('Change sheet file', () =>
                  updateSheet(schematic, selectedSheet.uuid, { file: event.target.value }),
                )
              }
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Page</span>
            <Input
              className="h-7 w-16"
              value={selectedSheet.page ?? ''}
              aria-label="Sheet page"
              onChange={(event) =>
                run('Change sheet page', () =>
                  updateSheet(schematic, selectedSheet.uuid, { page: event.target.value }),
                )
              }
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => props.onEnter(selectedSheet.uuid)}>
              Enter sheet
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  `Sync pins of ${selectedSheet.name}`,
                  () => syncSheetPins(schematic, selectedSheet.uuid, true).schematic,
                )
              }
            >
              Sync pins from labels
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                run(`Remove sheet ${selectedSheet.name}`, () =>
                  removeSheet(schematic, selectedSheet.uuid),
                )
              }
            >
              Remove sheet
            </Button>
          </div>
          <p className="font-medium">Sheet pins</p>
          {selectedSheet.pins.map((pin, index) => (
            <div key={pin.uuid} className="flex items-center gap-1">
              <Input
                className="h-7 flex-1"
                value={pin.name}
                aria-label={`Pin ${pin.name} name`}
                onChange={(event) =>
                  run(`Rename pin ${pin.name}`, () =>
                    renameSheetPin(schematic, selectedSheet.uuid, pin.uuid, event.target.value),
                  )
                }
              />
              <span className="text-muted-foreground">{pin.shape}</span>
              <Button
                size="sm"
                variant="ghost"
                disabled={index === 0}
                aria-label={`Move pin ${pin.name} up`}
                onClick={() => {
                  const order = selectedSheet.pins.map((candidate) => candidate.uuid);
                  [order[index - 1], order[index]] = [
                    order[index] as string,
                    order[index - 1] as string,
                  ];
                  run('Reorder sheet pins', () =>
                    reorderSheetPins(schematic, selectedSheet.uuid, order),
                  );
                }}
              >
                ↑
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove pin ${pin.name}`}
                onClick={() =>
                  run(`Remove pin ${pin.name}`, () =>
                    removeSheetPin(schematic, selectedSheet.uuid, pin.uuid),
                  )
                }
              >
                ✕
              </Button>
            </div>
          ))}
          <div className="flex items-end gap-1">
            <HierarchyRequiredField
              id="kicad-sheet-pin-name"
              label="New sheet pin name"
              value={pinName}
              placeholder="e.g. VCC"
              errors={pinErrors}
              onChange={setPinName}
              onEnter={addPinSubmit}
            />
            <Button size="sm" variant="outline" onClick={addPinSubmit}>
              Add pin
            </Button>
          </div>
          <FormErrorSummary errors={pinErrors} />
        </>
      )}
      {refs.length > 0 && (
        <>
          <p className="font-medium">Intersheet references</p>
          <div className="flex max-h-32 flex-col gap-0.5 overflow-y-auto">
            {refs.slice(0, 30).map((ref) => (
              <p
                key={`${ref.label}-${ref.fromSheet}-${ref.kind}`}
                className="text-muted-foreground"
              >
                {ref.label} on {ref.fromSheet} (p.{ref.fromPage}) → {ref.reference}
              </p>
            ))}
          </div>
        </>
      )}
      {issues.length > 0 && (
        <>
          <p className="font-medium">Hierarchy issues</p>
          {issues.slice(0, 10).map((issue) => (
            <p
              key={`${issue.rule}-${issue.message}`}
              className={issue.severity === 'error' ? 'text-destructive' : 'text-muted-foreground'}
            >
              {issue.message}
            </p>
          ))}
        </>
      )}
      {message && <p className="text-destructive">{message}</p>}
    </div>
  );
}
