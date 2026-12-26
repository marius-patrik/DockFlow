import dagre from '@dagrejs/dagre';
import {
  addEdge,
  Background,
  type Connection,
  Controls,
  type Edge,
  MiniMap,
  type Node,
  Panel,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';

const NODE_WIDTH = 190;
const NODE_HEIGHT = 56;

const initialNodes: Node[] = [
  { id: 'client', position: { x: 0, y: 0 }, data: { label: 'React client\nRsbuild + Tauri' } },
  { id: 'trpc', position: { x: 0, y: 0 }, data: { label: 'tRPC\nBun API' } },
  { id: 'db', position: { x: 0, y: 0 }, data: { label: 'PostgreSQL\nvia Drizzle' } },
  { id: 'state', position: { x: 0, y: 0 }, data: { label: 'Zustand store' } },
  { id: 'layout', position: { x: 0, y: 0 }, data: { label: 'Dockview layout' } },
  { id: 'terminal', position: { x: 0, y: 0 }, data: { label: 'xterm.js\nBun PTY' } },
  { id: 'editor', position: { x: 0, y: 0 }, data: { label: 'Monaco editor' } },
];

const initialEdges: Edge[] = [
  { id: 'client-trpc', source: 'client', target: 'trpc', animated: true, label: '/api/trpc' },
  { id: 'trpc-db', source: 'trpc', target: 'db', label: 'Drizzle' },
  { id: 'state-client', source: 'state', target: 'client' },
  { id: 'layout-client', source: 'layout', target: 'client' },
  { id: 'terminal-trpc', source: 'terminal', target: 'trpc', label: 'WebSocket' },
  { id: 'editor-client', source: 'editor', target: 'client' },
];

function layoutWithDagre(nodes: Node[], edges: Edge[], direction: 'LR' | 'TB'): Node[] {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, nodesep: 48, ranksep: 90 });
  for (const node of nodes) {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }
  dagre.layout(graph);
  return nodes.map((node) => {
    const positioned = graph.node(node.id);
    return {
      ...node,
      position: {
        x: positioned.x - NODE_WIDTH / 2,
        y: positioned.y - NODE_HEIGHT / 2,
      },
    };
  });
}

export function FlowPanel() {
  const [direction, setDirection] = useState<'LR' | 'TB'>('LR');
  const [nodes, setNodes, onNodesChange] = useNodesState(
    layoutWithDagre(initialNodes, initialEdges, 'LR'),
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const selectNode = useAppStore((state) => state.selectNode);

  const onConnect = useCallback(
    (connection: Connection) => setEdges((current) => addEdge(connection, current)),
    [setEdges],
  );

  const relayout = (nextDirection: 'LR' | 'TB') => {
    setDirection(nextDirection);
    setNodes((current) => layoutWithDagre(current, edges, nextDirection));
  };

  return (
    <div className="h-full w-full bg-background [&_.react-flow__node]:transition-transform [&_.react-flow__node]:duration-500">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        forceColorMode="dark"
        fitView
      >
        <Background />
        <Controls />
        <MiniMap pannable zoomable />
        <Panel position="top-right" className="flex gap-2">
          <Button
            size="sm"
            variant={direction === 'LR' ? 'default' : 'secondary'}
            onClick={() => relayout('LR')}
          >
            Dagre →
          </Button>
          <Button
            size="sm"
            variant={direction === 'TB' ? 'default' : 'secondary'}
            onClick={() => relayout('TB')}
          >
            Dagre ↓
          </Button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
