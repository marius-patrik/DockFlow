import type { GeometryNodeSocket } from './geometry-node-catalogue';

export const geo = (name: string): GeometryNodeSocket => ({ name, type: 'geometry' });
