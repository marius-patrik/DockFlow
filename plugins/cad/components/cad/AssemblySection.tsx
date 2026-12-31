import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type {
  CadComponentInstance,
  CadDesign,
  CadJoint,
  CadJointType,
} from '../../functions/cad-types';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Assembly sidebar section (Fusion parity §8): component browser with
 * hierarchy/restructure/replace/copy, ground/suppress/phantom flags,
 * joint creation + drive, and server analysis (BOM, interference,
 * clearance, diagnostics, mass). Geometry and joint solving run
 * server-side; this section only edits the document.
 */

const JOINT_TYPES: CadJointType[] = [
  'rigid',
  'revolute',
  'slider',
  'cylindrical',
  'pin-slot',
  'planar',
  'ball',
];

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

interface Analysis {
  diagnostics: string[];
  bom: Array<{ definitionId: string; name: string; quantity: number }>;
  mass: { volume: number; centroid: [number, number, number] };
  assembly?: {
    interference: Array<{ a: string; b: string; volume: number }>;
    clearances: Array<{ a: string; b: string; distance: number }>;
  };
  clearanceWarnings: Array<{ a: string; b: string; distance: number }>;
}

export function AssemblySection({
  design,
  savedDesigns,
  currentDesignId,
  onChange,
}: {
  design: CadDesign;
  savedDesigns: Array<{ id: number; name: string }>;
  currentDesignId: number | null;
  onChange: (design: CadDesign) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const analyse = useMutation(trpc.cad.assemblyAnalysis.mutationOptions());
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jointType, setJointType] = useState<CadJointType>('revolute');
  const definitions = design.componentDefinitions ?? [];
  const components = design.components ?? [];
  const joints = design.joints ?? [];

  const addPrimitive = (shape: 'box' | 'cylinder') => {
    const definitionId = uid('def');
    const instanceId = uid('comp');
    const offset = components.length * 30;
    onChange({
      ...design,
      componentDefinitions: [
        ...definitions,
        {
          id: definitionId,
          name: shape === 'box' ? 'Block' : 'Pin',
          features: [
            {
              id: uid('body'),
              kind: 'primitive',
              name: 'Body',
              shape,
              size: shape === 'box' ? [20, 20, 20] : [8, 30, 8],
              origin: [0, 0, shape === 'box' ? 10 : 15],
              operation: 'new',
            },
          ],
        },
      ],
      components: [
        ...components,
        {
          id: instanceId,
          name: `${shape === 'box' ? 'Block' : 'Pin'}:${components.length + 1}`,
          definitionId,
          transform: { translation: [offset, 0, 0], rotation: [0, 0, 0] },
          grounded: components.length === 0,
        },
      ],
    });
  };

  const insertExternal = (externalDesignId: number, name: string) => {
    const definitionId = uid('def');
    onChange({
      ...design,
      componentDefinitions: [...definitions, { id: definitionId, name, externalDesignId }],
      components: [
        ...components,
        {
          id: uid('comp'),
          name: `${name}:${components.length + 1}`,
          definitionId,
          transform: { translation: [components.length * 30, 40, 0], rotation: [0, 0, 0] },
        },
      ],
    });
  };

  const patchInstance = (id: string, patch: Partial<CadComponentInstance>) =>
    onChange({
      ...design,
      components: components.map((instance) =>
        instance.id === id ? { ...instance, ...patch } : instance,
      ),
    });

  const copyInstance = (instance: CadComponentInstance, independent: boolean) => {
    let definitionId = instance.definitionId;
    let nextDefinitions = definitions;
    if (independent) {
      const source = definitions.find((definition) => definition.id === definitionId);
      if (source) {
        definitionId = uid('def');
        nextDefinitions = [
          ...definitions,
          { ...structuredClone(source), id: definitionId, name: `${source.name} copy` },
        ];
      }
    }
    onChange({
      ...design,
      componentDefinitions: nextDefinitions,
      components: [
        ...components,
        {
          ...structuredClone(instance),
          id: uid('comp'),
          name: `${instance.name} copy`,
          definitionId,
          grounded: false,
          transform: {
            ...instance.transform,
            translation: [
              instance.transform.translation[0] + 30,
              instance.transform.translation[1],
              instance.transform.translation[2],
            ],
          },
        },
      ],
    });
  };

  const deleteInstance = (instance: CadComponentInstance) =>
    onChange({
      ...design,
      components: components
        .filter((entry) => entry.id !== instance.id)
        .map((entry) =>
          entry.parentId === instance.id ? { ...entry, parentId: instance.parentId } : entry,
        ),
      joints: joints.filter(
        (joint) => joint.parentInstanceId !== instance.id && joint.childInstanceId !== instance.id,
      ),
    });

  const addJoint = () => {
    const [parent, child] = components;
    if (!parent || !child) return;
    const joint: CadJoint = {
      id: uid('joint'),
      name: `${jointType} ${joints.length + 1}`,
      type: jointType,
      parentInstanceId: parent.id,
      childInstanceId: child.id,
      origin: [0, 0, 0],
      axis: [0, 0, 1],
      slotDirection: [1, 0, 0],
      offset: structuredClone(child.transform),
      values: [0, 0, 0],
      limits: [
        jointType === 'slider' || jointType === 'planar'
          ? { min: -50, max: 50, rest: 0 }
          : { min: -180, max: 180, rest: 0 },
        { min: -50, max: 50, rest: 0 },
        { min: -180, max: 180, rest: 0 },
      ],
    };
    onChange({ ...design, joints: [...joints, joint] });
  };

  const patchJoint = (id: string, patch: Partial<CadJoint>) =>
    onChange({
      ...design,
      joints: joints.map((joint) => (joint.id === id ? { ...joint, ...patch } : joint)),
    });

  const runAnalysis = async () => {
    try {
      setAnalysis(
        (await analyse.mutateAsync({ document: design, explodeFactor: 0.5 })) as Analysis,
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Assembly analysis failed');
    }
  };

  const nameOf = (id: string) => components.find((instance) => instance.id === id)?.name ?? id;

  return (
    <div className="mt-3 space-y-2">
      <div className="text-xs font-medium text-muted-foreground">Assembly</div>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-2 text-xs"
          onClick={() => addPrimitive('box')}
        >
          Add block
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-6 px-2 text-xs"
          onClick={() => addPrimitive('cylinder')}
        >
          Add pin
        </Button>
        {savedDesigns
          .filter((saved) => saved.id !== currentDesignId)
          .slice(0, 4)
          .map((saved) => (
            <Button
              key={saved.id}
              size="sm"
              variant="outline"
              className="h-6 px-2 text-xs"
              onClick={() => insertExternal(saved.id, saved.name)}
            >
              Insert {saved.name}
            </Button>
          ))}
      </div>
      {components.length === 0 && (
        <div className="text-xs text-muted-foreground">
          No components yet. Add a block or insert another design.
        </div>
      )}
      <ul className="space-y-2">
        {components.map((instance) => (
          <li key={instance.id} className="space-y-1 rounded-md bg-muted/40 p-2 text-xs">
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate font-medium">{instance.name}</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 px-1 text-xs"
                onClick={() => copyInstance(instance, false)}
              >
                Copy
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 px-1 text-xs"
                onClick={() => copyInstance(instance, true)}
              >
                Independent
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 px-1 text-xs"
                onClick={() => deleteInstance(instance)}
              >
                Delete
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <select
                aria-label={`Definition for ${instance.name}`}
                className="h-6 max-w-28 rounded bg-background px-1"
                value={instance.definitionId}
                onChange={(event) =>
                  patchInstance(instance.id, { definitionId: event.target.value })
                }
              >
                {definitions.map((definition) => (
                  <option key={definition.id} value={definition.id}>
                    {definition.name}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Parent of ${instance.name}`}
                className="h-6 max-w-28 rounded bg-background px-1"
                value={instance.parentId ?? ''}
                onChange={(event) =>
                  patchInstance(instance.id, { parentId: event.target.value || undefined })
                }
              >
                <option value="">Root</option>
                {components
                  .filter((entry) => entry.id !== instance.id)
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['grounded', 'Ground'],
                  ['suppressed', 'Suppress'],
                  ['phantom', 'Phantom'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={instance[key] ?? false}
                    onChange={(event) =>
                      patchInstance(instance.id, { [key]: event.target.checked })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {components.length >= 2 && (
        <div className="flex items-center gap-1">
          <select
            aria-label="Joint type"
            className="h-6 rounded bg-background px-1 text-xs"
            value={jointType}
            onChange={(event) => setJointType(event.target.value as CadJointType)}
          >
            {JOINT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={addJoint}>
            Add joint
          </Button>
        </div>
      )}
      <ul className="space-y-2">
        {joints.map((joint) => (
          <li key={joint.id} className="space-y-1 rounded-md bg-muted/40 p-2 text-xs">
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate font-medium">
                {joint.name} · {nameOf(joint.parentInstanceId)} → {nameOf(joint.childInstanceId)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 px-1 text-xs"
                onClick={() => patchJoint(joint.id, { values: [0, 0, 0] })}
              >
                Rest
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 px-1 text-xs"
                onClick={() =>
                  onChange({ ...design, joints: joints.filter((entry) => entry.id !== joint.id) })
                }
              >
                Delete
              </Button>
            </div>
            <div className="flex items-center gap-1">
              <span>Drive</span>
              <Input
                type="range"
                aria-label={`Drive ${joint.name}`}
                className="h-6 flex-1"
                min={joint.limits?.[0]?.min ?? -180}
                max={joint.limits?.[0]?.max ?? 180}
                value={joint.values[0]}
                onChange={(event) =>
                  patchJoint(joint.id, {
                    values: [Number(event.target.value), joint.values[1], joint.values[2]],
                  })
                }
              />
              <span className="w-10 text-end">{joint.values[0].toFixed(0)}</span>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={joint.suppressed ?? false}
                  onChange={(event) => patchJoint(joint.id, { suppressed: event.target.checked })}
                />
                Suppress
              </label>
            </div>
          </li>
        ))}
      </ul>
      {components.length > 0 && (
        <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={runAnalysis}>
          Analyse assembly
        </Button>
      )}
      {error && <div className="text-xs text-destructive">{error}</div>}
      {analysis && (
        <div className="space-y-1 text-xs text-muted-foreground">
          <div>
            Mass volume {analysis.mass.volume.toFixed(1)} mm³ · centre{' '}
            {analysis.mass.centroid.map((value) => value.toFixed(1)).join(', ')}
          </div>
          <div>
            BOM: {analysis.bom.map((row) => `${row.name} ×${row.quantity}`).join(' · ') || 'empty'}
          </div>
          {(analysis.assembly?.interference ?? []).map((entry) => (
            <div key={`${entry.a}-${entry.b}`} className="text-destructive">
              Interference {nameOf(entry.a)} × {nameOf(entry.b)}: {entry.volume.toFixed(1)} mm³
            </div>
          ))}
          {analysis.clearanceWarnings.map((entry) => (
            <div key={`${entry.a}-${entry.b}`}>
              Clearance {nameOf(entry.a)} × {nameOf(entry.b)}: {entry.distance.toFixed(2)} mm
            </div>
          ))}
          {analysis.diagnostics.map((diagnostic) => (
            <div key={diagnostic} className="text-destructive">
              {diagnostic}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
