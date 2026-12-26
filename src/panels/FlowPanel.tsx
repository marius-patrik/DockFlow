import {
  addEdge,
  Background,
  type Connection,
  Controls,
  type Edge,
  MiniMap,
  type Node,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import { useCallback } from 'react';
import { useAppStore } from '@/store/app-store';

const initialNodes: Node[] = [
  {
    id: 'client',
    position: { x: 40, y: 80 },
    data: { label: 'React client\nRsbuild + Tauri' },
    type: 'input',
  },
  { id: 'api', position: { x: 300, y: 80 }, data: { label: 'Bun API' } },
  { id: 'db', position: { x: 540, y: 80 }, data: { label: 'PostgreSQL\nvia Drizzle' } },
  { id: 'state', position: { x: 300, y: 240 }, data: { label: 'Zustand store' } },
  { id: 'layout', position: { x: 40, y: 240 }, data: { label: 'Dockview layout' } },
];

const initialEdges: Edge[] = [
  { id: 'client-api', source: 'client', target: 'api', animated: true, label: '/api' },
  { id: 'api-db', source: 'api', target: 'db', label: 'Drizzle' },
  { id: 'state-client', source: 'state', target: 'client' },
  { id: 'layout-client', source: 'layout', target: 'client' },
];

export function FlowPanel() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const selectNode = useAppStore((state) => state.selectNode);

  const onConnect = useCallback(
    (connection: Connection) => setEdges((current) => addEdge(connection, current)),
    [setEdges],
  );

  return (
    <div className="h-full w-full bg-background">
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
      </ReactFlow>
    </div>
  );
}
