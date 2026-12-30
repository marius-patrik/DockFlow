import type { Field, SocketValue } from './geometry-node-catalogue';

export const isField = (v: SocketValue | undefined): v is Field => typeof v === 'function';
