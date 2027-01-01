import { Button } from '@dockflow/lib/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { parseLayoutDocument } from '@dockflow/lib/declarative-layout/parse-layout-document';
import type { LayoutDocument } from '@dockflow/lib/declarative-layout/types';
import {
  type WholeShellSeeds,
  wholeShellLayoutDocument,
} from '@dockflow/lib/declarative-layout/whole-shell-layout-document';
import { PANEL_IDS } from '@dockflow/lib/panel-ids';
import { getSettingsValues, updateSettingsValues, useSetting } from '@dockflow/lib/settings';
import { useShellLayoutConfig } from '@dockflow/lib/shell-host/use-shell-layout-config';
import { addLayoutElement } from '@dockflow/plugin-layout/functions/declarative-layout/add-layout-element';
import { collectLayoutDiagnostics } from '@dockflow/plugin-layout/functions/declarative-layout/collect-layout-diagnostics';
import { layoutContainerIds } from '@dockflow/plugin-layout/functions/declarative-layout/layout-container-ids';
import { layoutElementCatalogue } from '@dockflow/plugin-layout/functions/declarative-layout/layout-element-catalogue';
import { moveLayoutNode } from '@dockflow/plugin-layout/functions/declarative-layout/move-layout-node';
import { removeLayoutNode } from '@dockflow/plugin-layout/functions/declarative-layout/remove-layout-node';
import { restoreLayoutNode } from '@dockflow/plugin-layout/functions/declarative-layout/restore-layout-node';
import { useMemo, useState } from 'react';
import { LayoutNodeView } from './LayoutNodeView';

/**
 * Declarative layout edit mode: the whole-shell tree rendered by
 * the declarative renderer, editable as data — select a node,
 * add any catalogue element (shell chrome, areas, every panel as
 * `panel:<id>`) into a container, move/remove/restore nodes, and
 * read the exact `layout.json` document. Edits persist per
 * account in `general.declarativeLayout` (localStorage + Postgres
 * settings sync); until the first edit the tree is seeded from
 * the current shell config + placement settings, losslessly.
 * Contract: .agents/requirements/declarative-layout.md
 */

function seedsFromSettings(): WholeShellSeeds {
  const values = getSettingsValues();
  const text = (key: string) =>
    typeof values[key] === 'string' ? (values[key] as string) : undefined;
  const num = (key: string) =>
    typeof values[key] === 'number' ? (values[key] as number) : undefined;
  const bool = (key: string) =>
    typeof values[key] === 'boolean' ? (values[key] as boolean) : undefined;
  return {
    sidebarPosition: text('appearance.sidebarPosition'),
    sidebarWidth: num('appearance.sidebarWidth'),
    sidebarVisible: bool('appearance.sidebarVisible'),
    titlebarPlacement: text('appearance.titlebarPlacement'),
    statusbarPlacement: text('appearance.statusbarPlacement'),
    secondarySidebarEnabled: bool('general.secondarySidebarEnabled'),
    secondarySidebarSide: text('general.secondarySidebarSide'),
    secondarySidebarWidth: num('general.secondarySidebarWidth'),
    secondaryPanelEnabled: bool('general.secondaryPanelEnabled'),
    secondaryPanelLocation: text('general.secondaryPanelLocation'),
    pinnedPlacement: text('general.pinnedPlacement'),
    activityBarSide: text('general.activityBarSide'),
    pinnedDockPosition: text('general.pinnedDockPosition'),
    omnibarLocation: text('general.omnibarLocation'),
    tabBarPosition: text('appearance.tabBarPosition'),
  };
}

export function DeclarativeLayoutEditor() {
  const config = useShellLayoutConfig();
  const stored = useSetting<unknown>('general.declarativeLayout');
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [elementToAdd, setElementToAdd] = useState<string>('panel:terminal');
  const [showJson, setShowJson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const document: LayoutDocument = useMemo(() => {
    if (stored && typeof stored === 'object') {
      try {
        return parseLayoutDocument(stored);
      } catch {
        // A malformed stored document falls back to the seeded
        // whole-shell tree — the shell never composes blank.
      }
    }
    return wholeShellLayoutDocument(config, seedsFromSettings());
  }, [stored, config]);

  const catalogue = useMemo(() => layoutElementCatalogue(PANEL_IDS), []);
  const knownElements = useMemo(
    () => new Set(catalogue.map((entry) => entry.elementId)),
    [catalogue],
  );
  const diagnostics = collectLayoutDiagnostics(document, knownElements);
  const containers = layoutContainerIds(document);
  const targetContainer =
    selectedId && containers.includes(selectedId) ? selectedId : (containers[0] ?? 'root');
  const labelFor = (elementId: string) =>
    catalogue.find((entry) => entry.elementId === elementId)?.label ?? elementId;

  const apply = (next: LayoutDocument) => {
    setError(null);
    // Editing the tree makes it the shell: renderer `tree` lets the
    // stored tree win over placement settings until switched back
    // to Auto in Appearance (general.declarativeShellRenderer).
    updateSettingsValues({
      'general.declarativeLayout': JSON.parse(JSON.stringify(next)) as Record<string, unknown>,
      'general.declarativeShellRenderer': 'tree',
    });
  };
  const attempt = (edit: () => LayoutDocument) => {
    try {
      apply(edit());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <div className="grid gap-2" data-declarative-layout-editor="">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Declarative layout (layout.json)
      </p>
      <p className="text-caption text-muted-foreground">
        The whole shell as one tree. Select a node, add elements — panels included as
        panel:&lt;id&gt; — move or remove them; removed nodes stay restorable below. Edits save to
        your account.
      </p>
      <div className="max-h-96 overflow-auto rounded-lg border border-border p-2">
        <div className="min-w-(--layout-declarative-tree-min-width)">
          <LayoutNodeView
            node={document.root}
            editMode
            selectedId={selectedId}
            onSelectNode={setSelectedId}
            knownElements={knownElements}
            bindings={{ settings: getSettingsValues() }}
            renderElement={(node) => (
              <span className="block truncate px-1.5 py-1 text-caption">
                {labelFor(node.element)}
                <span className="text-muted-foreground"> · {node.element}</span>
              </span>
            )}
            renderWindowArea={() => (
              <span className="block px-1.5 py-1 text-caption text-muted-foreground italic">
                Window area (tabs)
              </span>
            )}
          />
        </div>
      </div>
      {diagnostics.length > 0 ? (
        <ul className="grid gap-0.5 text-caption text-(--warning)">
          {diagnostics.map((diagnostic) => (
            <li key={`${diagnostic.kind}:${diagnostic.path}:${diagnostic.detail}`}>
              {diagnostic.kind}: {diagnostic.detail} at {diagnostic.path}
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-1.5">
        <Select value={elementToAdd} onValueChange={(value) => value && setElementToAdd(value)}>
          <SelectTrigger className="h-8 w-52 text-xs" aria-label="Element to add">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {catalogue.map((entry) => (
              <SelectItem key={entry.elementId} value={entry.elementId}>
                {entry.label} · {entry.elementId}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={() => attempt(() => addLayoutElement(document, targetContainer, elementToAdd))}
        >
          Add to {targetContainer}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={!selectedId || selectedId === 'root'}
          onClick={() =>
            selectedId && attempt(() => moveLayoutNode(document, selectedId, targetContainer, 0))
          }
        >
          Move selected first
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={!selectedId || selectedId === 'root'}
          onClick={() => selectedId && attempt(() => removeLayoutNode(document, selectedId))}
        >
          Remove selected
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          aria-pressed={showJson}
          onClick={() => setShowJson((value) => !value)}
        >
          {showJson ? 'Hide JSON' : 'Show JSON'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          onClick={() => {
            setError(null);
            updateSettingsValues({
              'general.declarativeLayout': null,
              'general.declarativeShellRenderer': 'auto',
            });
          }}
        >
          Reset tree
        </Button>
      </div>
      {(document.detached ?? []).length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-caption text-muted-foreground">Detached:</span>
          {(document.detached ?? []).map((node) => (
            <Button
              key={node.id ?? JSON.stringify(node)}
              variant="outline"
              size="sm"
              type="button"
              disabled={!node.id}
              onClick={() =>
                node.id &&
                attempt(() => restoreLayoutNode(document, node.id as string, targetContainer))
              }
            >
              Restore {node.id ?? 'node'}
            </Button>
          ))}
        </div>
      ) : null}
      {showJson ? (
        <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-muted/40 p-2 text-micro whitespace-pre-wrap">
          {JSON.stringify(document, null, 2)}
        </pre>
      ) : null}
    </div>
  );
}
