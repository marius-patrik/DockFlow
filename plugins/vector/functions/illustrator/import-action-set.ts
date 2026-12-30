import { type ActionDef, newId } from './model';

export function importActionSet(text: string): ActionDef[] {
  const parsed = JSON.parse(text) as { format?: string; actions?: ActionDef[] };
  if (parsed.format !== 'dockflow-actions' || !Array.isArray(parsed.actions))
    throw new Error('Not a Dockflow action set (.aia equivalent JSON)');
  return parsed.actions.map((a) => ({ ...a, id: newId('action') }));
}
