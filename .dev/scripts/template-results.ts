import { ATTEMPTS_PER_TASK, type EvalResults, type GoldenTask } from './golden-eval';

export function templateResults(tasks: GoldenTask[]): EvalResults {
  return {
    date: new Date().toISOString().slice(0, 10),
    model: '<model>',
    agentsHash: '<sha of .agents/AGENTS.md>',
    attempts: tasks.flatMap((task) =>
      Array.from({ length: ATTEMPTS_PER_TASK }, () => ({
        task: task.id,
        outcome: 0,
        gates: 0,
        scope: 0,
        judgement: 0,
        mergeReady: false,
      })),
    ),
  };
}
