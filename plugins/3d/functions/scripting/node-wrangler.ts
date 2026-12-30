import type { BlenderSceneDocument, BlenderScriptValue } from '../scene-types';
import { scriptingId } from './scripting-id';

/** Node Wrangler core over the first material node tree. */
export function nodeWrangler(
  document: BlenderSceneDocument,
  op: string,
  nodeId = '',
): { message: string; detail: Record<string, BlenderScriptValue> } {
  const material = (document.materials ?? []).find((entry) => entry.nodeTree);
  if (!material?.nodeTree)
    throw new Error('no material node tree; add a material with nodes first');
  const tree = material.nodeTree;
  const node = tree.nodes.find((entry) => entry.id === nodeId) ?? tree.nodes[0];
  if (!node) throw new Error('node tree is empty');
  switch (op) {
    case 'previewNode': {
      for (const entry of tree.nodes) entry.props.preview = entry.id === node.id;
      return { message: `previewing ${node.name}`, detail: { nodeId: node.id } };
    }
    case 'frameSelected': {
      const selected = tree.nodes.filter((entry) => entry.props.selected === true);
      const framed = selected.length ? selected : tree.nodes;
      const xs = framed.map((entry) => entry.x);
      const ys = framed.map((entry) => entry.y);
      const bounds = {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
      return {
        message: `framed ${framed.length} nodes`,
        detail: { ...bounds, count: framed.length },
      };
    }
    case 'mixInsert': {
      const mix = {
        id: scriptingId('node'),
        type: 'MixRGB',
        name: 'Mix',
        x: node.x + 220,
        y: node.y,
        inputs: {},
        props: { blendType: 'MIX', factor: 0.5 },
      };
      const outgoing = tree.links.filter((link) => link.fromNode === node.id);
      for (const link of outgoing) link.fromNode = mix.id;
      tree.nodes.push(mix);
      tree.links.push({
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: mix.id,
        toSocket: 'Color1',
      });
      return { message: `inserted Mix after ${node.name}`, detail: { nodeId: mix.id } };
    }
    case 'lazyConnect': {
      const target =
        tree.nodes.find((entry) => entry.id !== node.id && entry.id === nodeId) ??
        tree.nodes.find((entry) => entry.id !== node.id);
      if (!target) throw new Error('lazy connect needs a second node');
      const link = {
        id: scriptingId('link'),
        fromNode: node.id,
        fromSocket: 'Color',
        toNode: target.id,
        toSocket: 'Color',
      };
      tree.links.push(link);
      return { message: `connected ${node.name} -> ${target.name}`, detail: { linkId: link.id } };
    }
    case 'reloadImages': {
      const images = tree.nodes.filter((entry) => entry.type.includes('Image'));
      for (const image of images) image.props.reloadedAt = Date.now();
      return { message: `reloaded ${images.length} image nodes`, detail: { count: images.length } };
    }
    case 'cycleBlendType': {
      const blends = ['MIX', 'ADD', 'MULTIPLY', 'SCREEN', 'OVERLAY'];
      const current = typeof node.props.blendType === 'string' ? node.props.blendType : 'MIX';
      const next = blends[(blends.indexOf(current) + 1) % blends.length] as string;
      node.props.blendType = next;
      return { message: `${node.name} blend ${next}`, detail: { blendType: next } };
    }
    case 'textureSetup': {
      const setup = ['TexCoord', 'Mapping', 'ImageTexture'].map((type, index) => ({
        id: scriptingId('node'),
        type,
        name: type,
        x: node.x - 660 + index * 220,
        y: node.y,
        inputs: {},
        props: {},
      }));
      tree.nodes.push(...setup);
      tree.links.push(
        {
          id: scriptingId('link'),
          fromNode: setup[0]?.id ?? '',
          fromSocket: 'UV',
          toNode: setup[1]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[1]?.id ?? '',
          fromSocket: 'Vector',
          toNode: setup[2]?.id ?? '',
          toSocket: 'Vector',
        },
        {
          id: scriptingId('link'),
          fromNode: setup[2]?.id ?? '',
          fromSocket: 'Color',
          toNode: node.id,
          toSocket: 'Base Color',
        },
      );
      return {
        message: `texture setup for ${node.name}`,
        detail: { nodes: setup.map((entry) => entry.type) },
      };
    }
    default:
      throw new Error(`unknown Node Wrangler operation ${op}`);
  }
}
