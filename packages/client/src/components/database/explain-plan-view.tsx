import type { ExplainPlanNode } from '@dockflow/lib/panel-ux/parse-explain-plan';
import { useTranslation } from 'react-i18next';

function PlanNode({ node, depth }: { node: ExplainPlanNode; depth: number }) {
  const { t } = useTranslation();
  return (
    <li>
      <div
        className="flex flex-wrap items-baseline gap-x-2 px-3 py-1"
        style={{ paddingInlineStart: `${0.75 + depth * 1.25}rem` }}
      >
        <span className="font-mono text-xs font-medium">{node.label}</span>
        {node.detail ? (
          <span className="font-mono text-xs text-muted-foreground">{node.detail}</span>
        ) : null}
        {node.cost !== null ? (
          <span className="text-xs text-muted-foreground">
            {t('panelUx.explainCost', { cost: node.cost })}
          </span>
        ) : null}
        {node.rows !== null ? (
          <span className="text-xs text-muted-foreground">
            {t('panelUx.explainRows', { count: node.rows })}
          </span>
        ) : null}
      </div>
      {node.children.length > 0 ? (
        <ul>
          {node.children.map((child) => (
            <PlanNode key={child.id} node={child} depth={depth + 1} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Explain-plan tree (UX §20 Database): nested nodes with cost/rows. */
export function ExplainPlanView({ nodes }: { nodes: ExplainPlanNode[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="border-b border-border px-3 py-1.5 text-xs text-muted-foreground">
        {t('panelUx.explainPlanTitle')}
      </p>
      <ul className="py-1">
        {nodes.map((node) => (
          <PlanNode key={node.id} node={node} depth={0} />
        ))}
      </ul>
    </div>
  );
}
