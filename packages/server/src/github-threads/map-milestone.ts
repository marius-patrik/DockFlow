export const mapMilestone = (milestone: {
  number: number;
  title: string;
  description: string | null;
  state: string;
  open_issues: number;
  closed_issues: number;
  due_on: string | null;
}) => ({
  number: milestone.number,
  title: milestone.title,
  description: milestone.description,
  state: milestone.state,
  openIssues: milestone.open_issues,
  closedIssues: milestone.closed_issues,
  dueOn: milestone.due_on,
});
