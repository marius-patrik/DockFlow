import { NEEDS_MAINTAINER_APPROVAL_MARKER } from './todo-table';

export function todoRowNeedsMaintainerApproval(cells: string[]): boolean {
  const status = cells[5] ?? '';
  return (
    status.includes(NEEDS_MAINTAINER_APPROVAL_MARKER) ||
    status.includes('needs-maintainer-approval')
  );
}
