import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { hexToLinear, linearToHex } from '../../functions/materials';
import {
  exportNodeGroup,
  type NodeGroupOperator,
  type NodeGroupOperatorOptions,
  nodeGroupUsers,
} from '../../functions/node-groups';
import type {
  BlenderMaterial,
  BlenderNodeGroupSocket,
  BlenderSceneDocument,
  BlenderShaderNode,
  BlenderSocketType,
  Vec3,
} from '../../functions/scene-types';
import { searchShaderNodes } from '../../functions/shader-nodes';

/** Node groups (slice 25, §8): group data-block list with user
 * counts, create-from-selected, instance/ungroup/make-single-user,
 * interface socket editor (rename/default/tooltip/panel/move),
 * group tree node list, JSON export/import (append/link). Edits run
 * server-side through blender.nodeGroupOperator. */
interface Props {
  document: BlenderSceneDocument;
  material: BlenderMaterial;
  selectedNode: BlenderShaderNode | null;
  onGroupOperator: (operator: NodeGroupOperator, options?: NodeGroupOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const SOCKET_TYPES: BlenderSocketType[] = ['shader', 'color', 'float', 'vector'];

export function NodeGroupProperties({ document, material, selectedNode, onGroupOperator }: Props) {
  const groups = useMemo(() => document.nodeGroups ?? [], [document]);
  const users = useMemo(() => nodeGroupUsers(document), [document]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [socketName, setSocketName] = useState('');
  const [socketType, setSocketType] = useState<BlenderSocketType>('float');
  const [socketSide, setSocketSide] = useState<'inputs' | 'outputs'>('inputs');
  const [addNodeType, setAddNodeType] = useState('rgb');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [importSubmitted, setImportSubmitted] = useState(false);
  const { t } = useTranslation();
  const socketNameId = useId();
  const importId = useId();
  const importErrors = importSubmitted
    ? collectFormErrors([
        {
          fieldId: importId,
          label: 'Import group JSON',
          message: !importText.trim() ? t('formFieldRequired') : importError || null,
        },
      ])
    : [];
  const submitImport = (mode: 'append' | 'link') => {
    setImportSubmitted(true);
    if (!importText.trim()) {
      focusFormField(importId);
      return;
    }
    try {
      const asset = JSON.parse(importText) as unknown;
      setImportError('');
      setImportSubmitted(false);
      onGroupOperator('import', { asset, importMode: mode, source: 'imported JSON' });
    } catch {
      setImportError('Import text is not valid JSON.');
      focusFormField(importId);
    }
  };
  const group = groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null;
  const selectedInstance = selectedNode?.type === 'group' ? selectedNode : null;
  const canGroupSelected =
    selectedNode &&
    selectedNode.type !== 'output' &&
    selectedNode.type !== 'groupInput' &&
    selectedNode.type !== 'groupOutput';

  const socketRow = (side: 'inputs' | 'outputs', socket: BlenderNodeGroupSocket, index: number) => (
    <div key={`${side}-${socket.name}`} className="space-y-1 rounded-md border border-border p-1">
      <div className="flex items-center gap-1">
        <Input
          aria-label={`${side} socket name`}
          defaultValue={socket.name}
          onBlur={(e) => {
            if (e.target.value.trim() && e.target.value.trim() !== socket.name)
              onGroupOperator('interface', {
                groupId: group?.id,
                side,
                action: 'rename',
                socket: socket.name,
                newName: e.target.value,
              });
          }}
        />
        <span className="text-xs text-muted-foreground">{socket.type}</span>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Move ${socket.name} up`}
          onClick={() =>
            onGroupOperator('interface', {
              groupId: group?.id,
              side,
              action: 'move',
              socket: socket.name,
              direction: -1,
            })
          }
        >
          ↑
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Move ${socket.name} down`}
          onClick={() =>
            onGroupOperator('interface', {
              groupId: group?.id,
              side,
              action: 'move',
              socket: socket.name,
              direction: 1,
            })
          }
        >
          ↓
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Remove ${socket.name}`}
          onClick={() =>
            onGroupOperator('interface', {
              groupId: group?.id,
              side,
              action: 'remove',
              socket: socket.name,
            })
          }
        >
          ×
        </Button>
      </div>
      <div className="flex items-center gap-1">
        {socket.type === 'float' && (
          <NumericInput
            aria-label={`${socket.name} default`}
            step={0.05}
            className={selectClass}
            value={typeof socket.default === 'number' ? socket.default : 0}
            onChange={(defaultValue) =>
              onGroupOperator('interface', {
                groupId: group?.id,
                side,
                action: 'update',
                socket: socket.name,
                defaultValue,
              })
            }
          />
        )}
        {(socket.type === 'color' || socket.type === 'vector') && (
          <ColorPicker
            compact
            label={`${socket.name} default colour`}
            value={linearToHex((socket.default as Vec3) ?? [0.8, 0.8, 0.8])}
            onChange={(value) =>
              onGroupOperator('interface', {
                groupId: group?.id,
                side,
                action: 'update',
                socket: socket.name,
                defaultValue: hexToLinear(value),
              })
            }
          />
        )}
        <Input
          aria-label={`${socket.name} tooltip`}
          placeholder="Tooltip"
          defaultValue={socket.tooltip ?? ''}
          onBlur={(e) =>
            onGroupOperator('interface', {
              groupId: group?.id,
              side,
              action: 'update',
              socket: socket.name,
              tooltip: e.target.value,
            })
          }
        />
        <Input
          aria-label={`${socket.name} panel`}
          placeholder="Panel"
          defaultValue={socket.panel ?? ''}
          onBlur={(e) =>
            onGroupOperator('interface', {
              groupId: group?.id,
              side,
              action: 'update',
              socket: socket.name,
              panel: e.target.value,
            })
          }
        />
        <span className="sr-only">{index}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <h4 className="text-xs font-medium">Node groups</h4>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={!canGroupSelected}
          onClick={() =>
            selectedNode &&
            onGroupOperator('createFromSelection', {
              materialId: material.id,
              nodeIds: [selectedNode.id],
              name: 'Group',
            })
          }
        >
          Group selected node
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onGroupOperator('createEmpty', { name: 'Group' })}
        >
          New group
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onGroupOperator('purgeUnused')}>
          Purge unused
        </Button>
      </div>
      {selectedInstance && (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onGroupOperator('ungroup', { materialId: material.id, nodeId: selectedInstance.id })
            }
          >
            Ungroup
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onGroupOperator('makeSingleUser', {
                materialId: material.id,
                nodeId: selectedInstance.id,
              })
            }
          >
            Make single user
          </Button>
        </div>
      )}
      <div className="space-y-1">
        {groups.map((item) => (
          <Button
            variant="outline"
            size="sm"
            key={item.id}
            type="button"
            className={`block w-full truncate inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-xs ${
              group?.id === item.id ? 'border-primary' : 'border-border'
            }`}
            onClick={() => setSelectedGroupId(item.id)}
          >
            {item.name}
            <span className="text-muted-foreground">
              {' '}
              · {users.get(item.id) ?? 0} users{item.fakeUser ? ' · fake user' : ''}
              {item.linked ? ` · linked (${item.linked.source})` : ''}
            </span>
          </Button>
        ))}
        {groups.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No node groups yet — group a node or create one.
          </p>
        )}
      </div>

      {group && (
        <div className="space-y-2 rounded-md border border-border p-2">
          <Input
            aria-label="Group name"
            defaultValue={group.name}
            key={group.id}
            onBlur={(e) => {
              if (e.target.value.trim() && e.target.value.trim() !== group.name)
                onGroupOperator('rename', { groupId: group.id, name: e.target.value });
            }}
          />
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onGroupOperator('addInstance', { groupId: group.id, materialId: material.id })
              }
            >
              Add instance
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onGroupOperator('duplicate', { groupId: group.id })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant={group.fakeUser ? 'default' : 'outline'}
              onClick={() => onGroupOperator('toggleFakeUser', { groupId: group.id })}
            >
              Fake user
            </Button>
            {group.linked && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onGroupOperator('makeLocal', { groupId: group.id })}
              >
                Make local
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onGroupOperator('delete', { groupId: group.id })}
            >
              Delete
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const asset = exportNodeGroup(document, group.id);
                const blob = new Blob([JSON.stringify(asset, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const anchor = globalThis.document.createElement('a');
                anchor.href = url;
                anchor.download = `${group.name.replace(/[^\w-]+/g, '_')}.node-group.json`;
                anchor.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export JSON
            </Button>
          </div>

          <span className="block text-xs text-muted-foreground">Interface inputs</span>
          {group.interface.inputs.map((socket, index) => socketRow('inputs', socket, index))}
          <span className="block text-xs text-muted-foreground">Interface outputs</span>
          {group.interface.outputs.map((socket, index) => socketRow('outputs', socket, index))}
          <div className="flex gap-1">
            <Input
              id={socketNameId}
              aria-label="New socket name"
              placeholder="Socket name"
              value={socketName}
              onChange={(e) => setSocketName(e.target.value)}
            />
            <ChoiceSelect
              aria-label="New socket type"
              className={selectClass}
              value={socketType}
              onValueChange={(e) => setSocketType(e as BlenderSocketType)}
            >
              {SOCKET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </ChoiceSelect>
            <ChoiceSelect
              aria-label="New socket side"
              className={selectClass}
              value={socketSide}
              onValueChange={(e) => setSocketSide(e as 'inputs' | 'outputs')}
            >
              <option value="inputs">input</option>
              <option value="outputs">output</option>
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onGroupOperator('interface', {
                  groupId: group.id,
                  side: socketSide,
                  action: 'add',
                  name: socketName || 'Socket',
                  socketType,
                })
              }
            >
              Add socket
            </Button>
          </div>

          <span className="block text-xs text-muted-foreground">
            Group tree ({group.tree.nodes.length} nodes)
          </span>
          <div className="space-y-1">
            {group.tree.nodes.map((node) => (
              <div
                key={node.id}
                className="flex items-center justify-between rounded-md border border-border px-2 py-1 text-xs"
              >
                <span className="truncate">
                  {node.name}
                  <span className="text-muted-foreground"> · {node.type}</span>
                </span>
                {node.type !== 'groupInput' && node.type !== 'groupOutput' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${node.name} from group`}
                    onClick={() =>
                      onGroupOperator('treeOperator', {
                        groupId: group.id,
                        treeOperator: 'remove',
                        treeOptions: { nodeId: node.id },
                      })
                    }
                  >
                    ×
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label="Node type to add to group"
              className={selectClass}
              value={addNodeType}
              onValueChange={(e) => setAddNodeType(e)}
            >
              {searchShaderNodes('').map((def) => (
                <option key={def.type} value={def.type}>
                  {def.category} · {def.label}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onGroupOperator('treeOperator', {
                  groupId: group.id,
                  treeOperator: 'add',
                  treeOptions: { nodeType: addNodeType },
                })
              }
            >
              Add to group
            </Button>
          </div>
        </div>
      )}

      <label htmlFor={importId} className="block text-xs text-muted-foreground">
        Import group JSON
        <RequiredMark />
        <Textarea
          id={importId}
          aria-required="true"
          aria-invalid={importErrors.length > 0}
          aria-describedby={importErrors.length ? `${importId}-error` : undefined}
          className="h-16 w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            setImportError('');
          }}
          placeholder='{"format":"dockflow-node-group",…}'
        />
      </label>
      {importErrors.length > 0 && (
        <p id={`${importId}-error`} className="text-xs text-destructive">
          {importErrors[0]?.message}
        </p>
      )}
      <FormErrorSummary errors={importErrors} />
      <div className="flex gap-1">
        {(['append', 'link'] as const).map((mode) => (
          <Button key={mode} size="sm" variant="outline" onClick={() => submitImport(mode)}>
            {mode === 'append' ? 'Append' : 'Link'}
          </Button>
        ))}
      </div>
    </div>
  );
}
