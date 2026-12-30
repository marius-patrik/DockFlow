import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { alignSchematicToGrid } from '@/lib/kicad/align-schematic-to-grid';
import { cleanupSchematic } from '@/lib/kicad/cleanup-schematic';
import { createDesignBlock } from '@/lib/kicad/create-design-block';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { gridAlignmentReport } from '@/lib/kicad/grid-alignment-report';
import { parseDesignBlockLibrary } from '@/lib/kicad/parse-design-block-library';
import { placeDesignBlock } from '@/lib/kicad/place-design-block';
import { removeDesignBlock } from '@/lib/kicad/remove-design-block';
import type { Schematic } from '@/lib/kicad/schematic';
import type { DesignBlock, DesignBlockScope } from '@/lib/kicad/schematic-design-blocks';
import { searchDesignBlocks } from '@/lib/kicad/search-design-blocks';
import { serializeDesignBlockLibrary } from '@/lib/kicad/serialize-design-block-library';
import { upsertDesignBlock } from '@/lib/kicad/upsert-design-block';

interface Props {
  schematic: Schematic;
  accountKey: string;
  selectionIds: string[];
  onCommit: (label: string, schematic: Schematic) => void;
  onSelect: (ids: string[]) => void;
}
const inputClass = 'w-full rounded border bg-background px-1 py-0.5';

/**
 * Design blocks + cleanup section (slice 34): save the selection (or
 * whole sheet) as a reusable block with preview, place instances with
 * per-instance field overrides, library export/import, schematic
 * cleanup and grid alignment reports. Library persists per account.
 */
export function DesignBlocksSection(props: Props) {
  const { t } = useTranslation();
  const { schematic, onCommit } = props;
  const storageKey = `dockflow-kicad-design-blocks-${props.accountKey}`;
  const [library, setLibrary] = useState<DesignBlock[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<DesignBlockScope>('project');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = readScopedMirror(storageKey);
      if (raw) setLibrary(parseDesignBlockLibrary(raw));
    } catch {
      // storage unavailable; library stays in memory
    }
  }, [storageKey]);
  const persist = (next: DesignBlock[]) => {
    setLibrary(next);
    try {
      writeScopedMirror(storageKey, serializeDesignBlockLibrary(next));
    } catch {
      // storage full/unavailable; keep in-memory library
    }
  };
  const visible = useMemo(() => searchDesignBlocks(library, query), [library, query]);
  const selectedBlock = library.find((block) => block.id === selectedBlockId) ?? null;
  const cleanup = useMemo(() => cleanupSchematic(schematic, { dryRun: true }).report, [schematic]);
  const offGrid = useMemo(() => gridAlignmentReport(schematic), [schematic]);

  const save = () => {
    const block = createDesignBlock(schematic, props.selectionIds, {
      name: name || t('kicadDesignBlocks.defaultName'),
      description,
      scope,
    });
    persist(upsertDesignBlock(library, block));
    setSelectedBlockId(block.id);
    setNotice(t('kicadDesignBlocks.saved', { name: block.name, count: block.symbols.length }));
  };
  const place = (block: DesignBlock) => {
    const instanceFields: Record<string, Record<string, string>> = {};
    for (const [key, value] of Object.entries(overrides)) {
      if (!value) continue;
      const [reference, field] = key.split(':');
      if (!reference || !field) continue;
      instanceFields[reference] = { ...instanceFields[reference], [field]: value };
    }
    const result = placeDesignBlock(schematic, block, {
      x: 25.4 + block.bounds.width,
      y: 25.4,
      instanceFields,
    });
    onCommit(`Place design block ${block.name}`, result.schematic);
    props.onSelect(result.newUuids);
    setNotice(
      t('kicadDesignBlocks.placed', {
        name: block.name,
        refs: Object.values(result.referenceMap).join(', '),
      }),
    );
  };

  return (
    <section className="flex flex-col gap-1 border-t pt-2 text-xs">
      <h3 className="font-medium">{t('kicadDesignBlocks.title')}</h3>
      <input
        className={inputClass}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t('kicadDesignBlocks.namePlaceholder')}
        aria-label={t('kicadDesignBlocks.namePlaceholder')}
      />
      <input
        className={inputClass}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder={t('kicadDesignBlocks.descriptionPlaceholder')}
        aria-label={t('kicadDesignBlocks.descriptionPlaceholder')}
      />
      <div className="flex gap-1">
        <select
          className={inputClass}
          value={scope}
          onChange={(event) => setScope(event.target.value as DesignBlockScope)}
          aria-label={t('kicadDesignBlocks.scope')}
        >
          <option value="project">{t('kicadDesignBlocks.scopeProject')}</option>
          <option value="account">{t('kicadDesignBlocks.scopeAccount')}</option>
        </select>
        <Button size="sm" onClick={save}>
          {props.selectionIds.length > 0
            ? t('kicadDesignBlocks.saveSelection', { count: props.selectionIds.length })
            : t('kicadDesignBlocks.saveSheet')}
        </Button>
      </div>
      <input
        className={inputClass}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('kicadDesignBlocks.searchPlaceholder')}
        aria-label={t('kicadDesignBlocks.searchPlaceholder')}
      />
      {visible.map((block) => (
        <div key={block.id} className="flex items-center gap-1">
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(block.previewSvg)}`}
            alt=""
            className="h-8 w-10 shrink-0 rounded border bg-white object-contain"
          />
          <Button
            variant="plain"
            size="none"
            type="button"
            className="min-w-0 flex-1 truncate text-start"
            onClick={() => setSelectedBlockId(block.id)}
          >
            {block.name} · {block.symbols.length} · {block.scope}
          </Button>
          <Button size="sm" variant="outline" onClick={() => place(block)}>
            {t('kicadDesignBlocks.place')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('kicadDesignBlocks.delete')}
            onClick={() => persist(removeDesignBlock(library, block.id))}
          >
            ×
          </Button>
        </div>
      ))}
      {selectedBlock && (
        <div className="flex flex-col gap-1 rounded border p-1">
          <p className="font-medium">
            {selectedBlock.name}
            {selectedBlock.description ? ` — ${selectedBlock.description}` : ''}
          </p>
          {Object.entries(selectedBlock.instanceFields).map(([reference, fields]) =>
            fields.slice(0, 3).map((field) => (
              <label key={`${reference}:${field}`} className="flex items-center gap-1">
                <span className="w-24 shrink-0 truncate">
                  {reference} {field}
                </span>
                <input
                  className={inputClass}
                  value={overrides[`${reference}:${field}`] ?? ''}
                  onChange={(event) =>
                    setOverrides({ ...overrides, [`${reference}:${field}`]: event.target.value })
                  }
                  placeholder={t('kicadDesignBlocks.instanceFieldPlaceholder')}
                  aria-label={t('kicadDesignBlocks.instanceFieldPlaceholder')}
                />
              </label>
            )),
          )}
        </div>
      )}
      <div className="flex gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadBoardFiles([
              { filename: 'design-blocks.json', content: serializeDesignBlockLibrary(library) },
            ])
          }
        >
          {t('kicadDesignBlocks.exportLibrary')}
        </Button>
        <label className="cursor-pointer rounded border px-2 py-1">
          {t('kicadDesignBlocks.importLibrary')}
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              fireAndForget(
                'import KiCad design block library',
                file.text().then((text) => {
                  let next = library;
                  for (const block of parseDesignBlockLibrary(text))
                    next = upsertDesignBlock(next, block);
                  persist(next);
                  setNotice(t('kicadDesignBlocks.imported', { count: next.length }));
                }),
              );
            }}
          />
        </label>
      </div>
      <div className="flex flex-col gap-1 border-t pt-1">
        <p>
          {t('kicadDesignBlocks.cleanupSummary', {
            wires: cleanup.removedWires.length,
            labels: cleanup.removedLabels.length,
            junctions: cleanup.removedJunctions,
            noConnects: cleanup.removedNoConnects,
          })}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const result = cleanupSchematic(schematic);
            onCommit('Clean up schematic', result.schematic);
            setNotice(t('kicadDesignBlocks.cleanupDone'));
          }}
        >
          {t('kicadDesignBlocks.cleanup')}
        </Button>
        <p>{t('kicadDesignBlocks.offGrid', { count: offGrid.length })}</p>
        {offGrid.slice(0, 5).map((item) => (
          <p key={item.uuid} className="text-muted-foreground">
            {item.label}: ({item.x.toFixed(2)}, {item.y.toFixed(2)}) → ({item.snappedX.toFixed(2)},{' '}
            {item.snappedY.toFixed(2)})
          </p>
        ))}
        <Button
          size="sm"
          variant="outline"
          disabled={offGrid.length === 0}
          onClick={() => {
            const result = alignSchematicToGrid(schematic);
            onCommit('Align schematic to grid', result.schematic);
            setNotice(t('kicadDesignBlocks.aligned', { count: result.moved.length }));
          }}
        >
          {t('kicadDesignBlocks.alignGrid')}
        </Button>
      </div>
      {notice && (
        <p role="status" className="text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}
