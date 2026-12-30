import { mapMinimizedState } from '@dockflow/client/lib/map-minimized-state';
import { COMMENT_MINIMIZE_CLASSIFIERS } from '@dockflow/plugin-forge/functions/github-comment-minimize';
import { z } from 'zod';
import { githubClient, runGithub } from './github';
import { protectedProcedure } from './procedure';

/**
 * Comment minimize/hide (Repository slice 47): GraphQL
 * minimizeComment / unminimizeComment work on every Minimizable
 * comment kind (issue/PR, inline review, discussion) by node id, so
 * one procedure pair serves all surfaces. GitHub enforces who may
 * minimize; the panel offers it only when viewerCanMinimize is true.
 * Auto-MCP like every procedure.
 */
const nodeId = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_+/=-]+$/, 'Invalid GitHub node id');

type MinimizeResponse = {
  minimizeComment?: { minimizedComment: unknown };
  unminimizeComment?: { unminimizedComment: unknown };
};

export const githubCommentMinimizeProcedures = {
  githubMinimizeComment: protectedProcedure
    .input(
      z.object({
        subjectId: nodeId,
        classifier: z.enum(COMMENT_MINIMIZE_CLASSIFIERS),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<MinimizeResponse>(
          `mutation ($input: MinimizeCommentInput!) {
            minimizeComment(input: $input) {
              minimizedComment { isMinimized minimizedReason viewerCanMinimize }
            }
          }`,
          { input: { subjectId: input.subjectId, classifier: input.classifier } },
        ),
      );
      return mapMinimizedState(data.minimizeComment?.minimizedComment);
    }),

  githubUnminimizeComment: protectedProcedure
    .input(z.object({ subjectId: nodeId }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(() =>
        octokit.graphql<MinimizeResponse>(
          `mutation ($input: UnminimizeCommentInput!) {
            unminimizeComment(input: $input) {
              unminimizedComment { isMinimized minimizedReason viewerCanMinimize }
            }
          }`,
          { input: { subjectId: input.subjectId } },
        ),
      );
      return mapMinimizedState(data.unminimizeComment?.unminimizedComment);
    }),
};
