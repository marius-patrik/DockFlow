import { z } from 'zod';
import { hostProcedure } from '../../procedure';
import { compactLocations } from './compact-locations';
import { positionTool } from './position-tool';
import { positionInput } from './router-inputs';

export const navigationProcedures = {
  hover: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { result } = await positionTool(ctx.session.user.id, 'textDocument/hover', input);
    return result ?? { contents: null };
  }),

  definition: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/definition',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  typeDefinition: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/typeDefinition',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  implementation: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/implementation',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  references: hostProcedure
    .input(positionInput.extend({ includeDeclaration: z.boolean().default(true) }))
    .query(async ({ ctx, input }) => {
      const { workspaceRoot, result } = await positionTool(
        ctx.session.user.id,
        'textDocument/references',
        input,
        { context: { includeDeclaration: input.includeDeclaration } },
      );
      return compactLocations(workspaceRoot, result);
    }),
};
