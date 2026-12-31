import type { CadDesign, CadRecomputeResult } from '../../functions/cad-types';
import { AccessibilitySection } from './AccessibilitySection';
import { AssemblySection } from './AssemblySection';
import { BodiesSection } from './BodiesSection';
import { CamSection } from './CamSection';
import { CollaborationSection } from './CollaborationSection';
import { CustomisationSection } from './CustomisationSection';
import { DocumentsSection } from './DocumentsSection';
import { DrawingSection } from './DrawingSection';
import { DressUpSection } from './DressUpSection';
import { ElectronicsSection } from './ElectronicsSection';
import { ExportSection } from './ExportSection';
import { FormSection } from './FormSection';
import { GenerativeSection } from './GenerativeSection';
import { HoleThreadSection } from './HoleThreadSection';
import { ImportSection } from './ImportSection';
import { MaterialsSection } from './MaterialsSection';
import { ModifySection } from './ModifySection';
import { PatternSection } from './PatternSection';
import { RenderSection } from './RenderSection';
import { SheetMetalSection } from './SheetMetalSection';
import { SimulationSection } from './SimulationSection';
import { SketchSection } from './SketchSection';
import { SurfaceSection } from './SurfaceSection';
import { VerificationSection } from './VerificationSection';
import { VersionsSection } from './VersionsSection';
import { ViewportSection } from './ViewportSection';

export interface CadOpenedDesign {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

/** Sidebar section stack for the CAD panel, extracted from CadPanel
 * (god-file split, row 28). Pure composition: state stays in CadPanel. */
export function CadSections({
  design,
  name,
  designId,
  result,
  savedDesigns,
  selectedFeatureId,
  applyDesign,
  onNotice,
  onSelectFeature,
  onOpenDesign,
}: {
  design: CadDesign;
  name: string;
  designId: number | null;
  result: CadRecomputeResult | null;
  savedDesigns: Array<{ id: number; name: string }>;
  selectedFeatureId: string | null;
  applyDesign: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
  onSelectFeature: (id: string | null) => void;
  onOpenDesign: (row: CadOpenedDesign) => void;
}) {
  const setError = onNotice;
  const setSelectedFeatureId = onSelectFeature;
  return (
    <>
      <MaterialsSection
        design={design}
        volumeMm3={result?.mass.volume ?? null}
        onChange={applyDesign}
        onNotice={setError}
      />
      <SimulationSection design={design} onChange={applyDesign} onNotice={setError} />
      <GenerativeSection design={design} onChange={applyDesign} onNotice={setError} />
      <CamSection design={design} onChange={applyDesign} onNotice={setError} />
      <DrawingSection
        design={design}
        designName={name}
        bbox={result?.mass.bbox ?? null}
        onChange={applyDesign}
        onNotice={setError}
      />
      <RenderSection design={design} designName={name} onChange={applyDesign} onNotice={setError} />
      <ElectronicsSection
        design={design}
        designName={name}
        bbox={result?.mass.bbox ?? null}
        onChange={applyDesign}
        onNotice={setError}
      />
      <CustomisationSection
        design={design}
        designName={name}
        onChange={applyDesign}
        onNotice={setError}
      />
      <AccessibilitySection
        design={design}
        onChange={applyDesign}
        onSelectFeature={setSelectedFeatureId}
      />
      <AssemblySection
        design={design}
        savedDesigns={savedDesigns}
        currentDesignId={designId}
        onChange={applyDesign}
      />
      <SheetMetalSection
        design={design}
        onApplyRule={(rule) => applyDesign({ ...design, sheetMetalRule: rule })}
      />
      <DocumentsSection
        design={design}
        designId={designId}
        onChange={applyDesign}
        onNotice={setError}
        onOpen={onOpenDesign}
      />
      <VersionsSection designId={designId} onNotice={setError} onOpen={onOpenDesign} />
      <CollaborationSection
        design={design}
        designId={designId}
        designName={name}
        selectedFeatureId={selectedFeatureId}
        onNotice={setError}
        onOpen={onOpenDesign}
      />
      <ImportSection
        design={design}
        designId={designId}
        savedDesigns={savedDesigns}
        onChange={applyDesign}
        onNotice={setError}
        onOpen={onOpenDesign}
      />
      <SketchSection design={design} onChange={applyDesign} />
      <HoleThreadSection design={design} onChange={applyDesign} />
      <DressUpSection design={design} onChange={applyDesign} />
      <PatternSection design={design} onChange={applyDesign} />
      <ModifySection design={design} onChange={applyDesign} />
      <SurfaceSection design={design} onChange={applyDesign} />
      <BodiesSection
        design={design}
        bodies={result?.bodies}
        onChange={applyDesign}
        onNotice={setError}
      />
      <FormSection design={design} onChange={applyDesign} />
      <ViewportSection
        design={design}
        result={result}
        selectedFeatureId={selectedFeatureId}
        onChange={applyDesign}
      />
      <ExportSection design={design} designName={name} onNotice={setError} />
      <VerificationSection onNotice={setError} />
    </>
  );
}
