import { encoder } from './context-bus-core';

export function contextBodyBytes(body: string): number {
  return encoder.encode(body).length;
}
