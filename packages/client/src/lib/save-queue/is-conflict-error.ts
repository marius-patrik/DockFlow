export function isConflictError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const shaped = error as {
    data?: { code?: unknown; httpStatus?: unknown };
    shape?: { data?: { code?: unknown; httpStatus?: unknown } };
    message?: unknown;
  };
  const data = shaped.data ?? shaped.shape?.data;
  return (
    data?.code === 'CONFLICT' ||
    data?.httpStatus === 409 ||
    (typeof shaped.message === 'string' && shaped.message.includes('Record changed since'))
  );
}
