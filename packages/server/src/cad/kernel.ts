import { TRPCError } from '@trpc/server';
import { cadKernelInstalled } from '../cad-kernel-installed';
import { callCadKernel } from '../call-cad-kernel';

export async function kernel<T>(request: Record<string, unknown>): Promise<T> {
  if (!cadKernelInstalled()) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'CAD kernel (OCCT) is not installed on the server yet',
    });
  }
  try {
    return await callCadKernel<T>(request);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD kernel error',
    });
  }
}
