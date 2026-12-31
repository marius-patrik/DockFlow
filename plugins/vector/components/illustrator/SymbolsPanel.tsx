import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { promptText } from '@dockflow/lib/prompt/prompt-text';
import { useState } from 'react';

import { breakSymbolLink } from '../../functions/illustrator/break-symbol-link';
import { createSymbolFromSelection } from '../../functions/illustrator/create-symbol-from-selection';
import { deleteUnusedSymbols } from '../../functions/illustrator/delete-unused-symbols';
import { duplicateSymbol } from '../../functions/illustrator/duplicate-symbol';
import { expandSymbolInstance } from '../../functions/illustrator/evaluate';
import { expandSymbolSet } from '../../functions/illustrator/expand-symbol-set';
import type { VectorDocument, VectorNode } from '../../functions/illustrator/model';
import { redefineSymbol } from '../../functions/illustrator/redefine-symbol';
import { replaceSymbolInstances } from '../../functions/illustrator/replace-symbol-instances';
import { symbolInstanceCount } from '../../functions/illustrator/symbol-instance-count';
import type { SymbolismTool } from '../../functions/illustrator/symbols';

import { panelHeading, panelSection } from './panel-controls';
import { Num } from './panel-controls-num';
import { Sel } from './panel-controls-sel';

/** Symbols panel (parity §12). */
export function SymbolsPanel({
  doc,
  selection,
  onDoc,
  onStatus,
  onPlace,
  onEditSymbol,
  symbolismTool,
  onSymbolismTool,
  symbolism,
  onSymbolism,
  currentSymbolId,
  onCurrentSymbol,
}: {
  doc: VectorDocument;
  selection: VectorNode[];
  onDoc: (doc: VectorDocument) => void;
  onStatus: (status: string) => void;
  onPlace: (symbolId: string) => void;
  onEditSymbol: (symbolId: string) => void;
  symbolismTool: SymbolismTool;
  onSymbolismTool: (tool: SymbolismTool) => void;
  symbolism: { diameter: number; intensity: number; density: number };
  onSymbolism: (options: { diameter: number; intensity: number; density: number }) => void;
  currentSymbolId: string | null;
  onCurrentSymbol: (id: string | null) => void;
}) {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('list');
  const currentId = currentSymbolId;
  const setCurrentId = onCurrentSymbol;
  const symbols = doc.symbols.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()));
  const current = doc.symbols.find((s) => s.id === currentId) ?? null;
  const selectedInstances = selection.filter((n) => n.kind === 'symbol');
  const newSymbol = async (kind: 'static' | 'dynamic') => {
    if (selection.length === 0) return;
    const name = await promptText({ title: 'Symbol name', initialValue: 'New symbol' });
    if (!name) return;
    const result = createSymbolFromSelection(
      doc,
      selection.map((n) => n.id),
      name,
      kind,
    );
    onDoc(result.document);
    setCurrentId(result.symbol.id);
    onStatus(`${kind} symbol ${name} created`);
  };
  return (
    <div className={panelSection}>
      <div className="flex gap-1">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search symbols"
          aria-label="Search symbols"
          className="min-w-0 flex-1 rounded border bg-transparent px-2 py-1 text-xs"
        />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setView(view === 'grid' ? 'list' : 'grid')}
        >
          {view === 'grid' ? 'List' : 'Grid'}
        </Button>
      </div>
      <div className={view === 'grid' ? 'grid grid-cols-3 gap-1' : 'space-y-1'}>
        {symbols.map((symbol) => (
          <Button
            variant="secondary"
            size="sm"
            key={symbol.id}
            type="button"
            aria-pressed={symbol.id === currentId}
            data-highlight-active={symbol.id === currentId || undefined}
            className="rounded border px-2 py-1 text-start text-xs"
            onClick={() => setCurrentId(symbol.id)}
            onDoubleClick={() => onPlace(symbol.id)}
          >
            <span className="block truncate font-medium">{symbol.name}</span>
            <span className="text-muted-foreground">
              {symbol.kind} · {symbolInstanceCount(doc, symbol.id)} instances
            </span>
          </Button>
        ))}
        {symbols.length === 0 && <p className="text-xs text-muted-foreground">No symbols match.</p>}
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" disabled={!current} onClick={() => current && onPlace(current.id)}>
          Place instance
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!current}
          onClick={() => current && onEditSymbol(current.id)}
        >
          Edit symbol
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selectedInstances.length === 0}
          onClick={() =>
            onDoc(
              breakSymbolLink(
                doc,
                selectedInstances.map((n) => n.id),
                expandSymbolInstance,
              ),
            )
          }
        >
          Break link
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!current || selectedInstances.length === 0}
          onClick={() =>
            current &&
            onDoc(
              replaceSymbolInstances(
                doc,
                selectedInstances.map((n) => n.id),
                current.id,
              ),
            )
          }
        >
          Replace instances
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!current || selection.length === 0}
          onClick={() =>
            current &&
            onDoc(
              redefineSymbol(
                doc,
                current.id,
                selection.map((n) => n.id),
              ),
            )
          }
        >
          Redefine from selection
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!current}
          onClick={() => current && onDoc(duplicateSymbol(doc, current.id))}
        >
          Duplicate
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={selection.length === 0}
          onClick={() =>
            onDoc(
              expandSymbolSet(
                doc,
                selection.map((n) => n.id),
              ),
            )
          }
        >
          Expand symbol set
        </Button>
      </div>
      <div>
        <p className={panelHeading}>New symbol from selection</p>
        <div className="mt-1 flex gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={selection.length === 0}
            onClick={() => void newSymbol('dynamic')}
          >
            Dynamic
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={selection.length === 0}
            onClick={() => void newSymbol('static')}
          >
            Static
          </Button>
        </div>
      </div>
      {current && (
        <div className="space-y-1">
          <p className={panelHeading}>Symbol options — {current.name}</p>
          <Sel
            label="Export type"
            value={current.exportType}
            options={[
              ['graphic', 'Graphic'],
              ['movie-clip', 'Movie clip'],
            ]}
            onCommit={(v) =>
              onDoc({
                ...doc,
                symbols: doc.symbols.map((s) =>
                  s.id === current.id ? { ...s, exportType: v } : s,
                ),
              })
            }
          />
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Registration point</span>
            <span
              className="grid grid-cols-3 gap-0.5"
              role="radiogroup"
              aria-label="Registration point"
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <Button
                  variant="secondary"
                  size="default"
                  key={i}
                  type="button"
                  aria-pressed={current.registration === i}
                  aria-label={`Registration ${i + 1}`}
                  className={`size-3 rounded-full border ${current.registration === i ? 'bg-accent-foreground' : ''}`}
                  onClick={() =>
                    onDoc({
                      ...doc,
                      symbols: doc.symbols.map((s) =>
                        s.id === current.id ? { ...s, registration: i } : s,
                      ),
                    })
                  }
                />
              ))}
            </span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onDoc({
                ...doc,
                symbols: doc.symbols.filter((s) => s.id !== current.id),
              });
              setCurrentId(null);
            }}
          >
            Delete symbol
          </Button>
        </div>
      )}
      <div className="space-y-1">
        <p className={panelHeading}>Symbolism tools</p>
        <div className="flex flex-wrap gap-1">
          {(
            [
              'sprayer',
              'shifter',
              'scruncher',
              'sizer',
              'spinner',
              'stainer',
              'screener',
              'styler',
            ] as SymbolismTool[]
          ).map((tool) => (
            <Button
              key={tool}
              size="sm"
              variant={symbolismTool === tool ? 'default' : 'outline'}
              onClick={() => onSymbolismTool(tool)}
            >
              {tool}
            </Button>
          ))}
        </div>
        <Num
          label="Diameter"
          value={symbolism.diameter}
          onCommit={(v) => onSymbolism({ ...symbolism, diameter: v })}
        />
        <Num
          label="Intensity %"
          value={symbolism.intensity}
          onCommit={(v) => onSymbolism({ ...symbolism, intensity: v })}
        />
        <Num
          label="Density %"
          value={symbolism.density}
          onCommit={(v) => onSymbolism({ ...symbolism, density: v })}
        />
        <p className="text-xs text-muted-foreground">
          Pick a tool, then click the canvas (Symbol Sprayer, Shift+S). Sprayer uses the selected
          symbol.
        </p>
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          onDoc(deleteUnusedSymbols(doc));
          onStatus('Unused symbols deleted');
        }}
      >
        Delete unused symbols
      </Button>
    </div>
  );
}
