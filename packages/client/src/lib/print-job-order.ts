/** Page sequence for a print job: collated copies repeat the whole
 * document, uncollated copies repeat each page. Pages are 1-based. */
export function printJobOrder(pageCount: number, copies: number, collate: boolean): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 0) {
    throw new RangeError(`invalid-page-count:${pageCount}`);
  }
  if (!Number.isInteger(copies) || copies < 1) {
    throw new RangeError(`invalid-copies:${copies}`);
  }
  const order: number[] = [];
  if (collate) {
    for (let copy = 0; copy < copies; copy++) {
      for (let page = 1; page <= pageCount; page++) order.push(page);
    }
  } else {
    for (let page = 1; page <= pageCount; page++) {
      for (let copy = 0; copy < copies; copy++) order.push(page);
    }
  }
  return order;
}
