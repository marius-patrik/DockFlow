import { ScriptFacade } from '../scripting-interpreter';

export function vectorFacade(
  read: () => [number, number, number],
  write: (value: [number, number, number]) => void,
): ScriptFacade {
  return new ScriptFacade(
    `Vector (${read().join(', ')})`,
    (name) => {
      const vec = read();
      if (name === '__items__') return [...vec];
      if (name === 'x') return vec[0];
      if (name === 'y') return vec[1];
      if (name === 'z') return vec[2];
      if (name === 'length') return Math.hypot(...vec);
      return undefined;
    },
    (name, value) => {
      const vec = read();
      const index = name === 'x' ? 0 : name === 'y' ? 1 : name === 'z' ? 2 : -1;
      if (index < 0 || typeof value !== 'number') return false;
      const next: [number, number, number] = [...vec];
      (next as number[])[index] = value;
      write(next);
      return true;
    },
    {
      get: (key) => read()[Number(key)],
      set: (key, value) => {
        const vec = read();
        const index = Number(key);
        if (index >= 0 && index < 3 && typeof value === 'number') {
          const next: [number, number, number] = [...vec];
          (next as number[])[index] = value;
          write(next);
        }
      },
    },
  );
}
