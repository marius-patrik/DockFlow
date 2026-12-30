import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { contextItemsInput } from './context-item-input';
import { prepareContextItems } from './prepare-context-items';
import type { ContextItem } from '@dockflow/client/lib/context-bus-core';

/** Validate + hydrate + render for the streaming agent path. */
export const prepareContextProcedure = protectedProcedure
  .input(z.object({ items: contextItemsInput }))
  .mutation(async ({ ctx, input }) =>
    prepareContextItems(ctx.session.user.id, input.items as ContextItem[]),
  );
