import { type MutableRefObject, useCallback, useRef } from 'react';
import type { CadDesign, CadRecomputeResult } from '../functions/cad-types';
import { createLatestWinsRunner } from './latest-wins-runner';

/** Serial latest-wins save + recompute for the CAD panel: overlapping
 * saves shared one baseUpdatedAt and 409'd against each other, and
 * every click stacked another full-document recompute behind them. */
export function useCadDesignRunners(options: {
  save: (input: {
    id: number;
    document: CadDesign;
    baseUpdatedAt: string | undefined;
  }) => Promise<{ updatedAt: string }>;
  recompute: (input: { document: CadDesign }) => Promise<CadRecomputeResult>;
  baseUpdatedAt: MutableRefObject<string | undefined>;
  setResult: (result: CadRecomputeResult) => void;
  setError: (error: string | null) => void;
}) {
  const { save, recompute, baseUpdatedAt, setResult, setError } = options;
  const recomputeRunner = useRef(
    createLatestWinsRunner<CadDesign>(
      async (doc) => {
        setResult(await recompute({ document: doc }));
        setError(null);
      },
      (e) => setError(e instanceof Error ? e.message : 'Recompute failed'),
    ),
  );
  const runRecompute = useCallback(async (doc: CadDesign) => recomputeRunner.current.run(doc), []);
  const saveRunner = useRef(
    createLatestWinsRunner<{ id: number; document: CadDesign }>(
      async ({ id, document }) => {
        const saved = await save({ id, document, baseUpdatedAt: baseUpdatedAt.current });
        baseUpdatedAt.current = saved.updatedAt;
      },
      (e) => setError(e instanceof Error ? e.message : 'Save failed'),
    ),
  );
  return { runRecompute, saveRunner };
}
