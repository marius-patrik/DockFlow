import { z } from 'zod';
import type { ContextItem } from '../../lib/context-bus-core';
import { protectedProcedure } from '../procedure';
import { contextItemsInput } from './context-item-input';
import { prepareContextItems } from './prepare-context-items';

/** Validate + hydrate + render for the streaming agent path. */
export const prepareContextProcedure = protectedProcedure
  .input(z.object({ items: contextItemsInput }))
  .mutation(async ({ ctx, input }) =>
    prepareContextItems(ctx.session.user.id, input.items as ContextItem[]),
  );
