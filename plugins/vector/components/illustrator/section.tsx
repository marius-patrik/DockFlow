import { panelHeading, panelSection } from './panel-controls';

export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className={`${panelSection} border-b`}>
    <div className={panelHeading}>{title}</div>
    {children}
  </div>
);
