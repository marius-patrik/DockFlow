import type { CadDesign, CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';
import { AccessibilitySection } from '@/components/cad/AccessibilitySection';
import { AssemblySection } from '@/components/cad/AssemblySection';
import { BodiesSection } from '@/components/cad/BodiesSection';
import { CamSection } from '@/components/cad/CamSection';
import { CollaborationSection } from '@/components/cad/CollaborationSection';
import { CustomisationSection } from '@/components/cad/CustomisationSection';
import { DocumentsSection } from '@/components/cad/DocumentsSection';
import { DrawingSection } from '@/components/cad/DrawingSection';
import { DressUpSection } from '@/components/cad/DressUpSection';
import { ElectronicsSection } from '@/components/cad/ElectronicsSection';
import { ExportSection } from '@/components/cad/ExportSection';
import { FormSection } from '@/components/cad/FormSection';
import { GenerativeSection } from '@/components/cad/GenerativeSection';
import { HoleThreadSection } from '@/components/cad/HoleThreadSection';
import { ImportSection } from '@/components/cad/ImportSection';
import { MaterialsSection } from '@/components/cad/MaterialsSection';
import { ModifySection } from '@/components/cad/ModifySection';
import { PatternSection } from '@/components/cad/PatternSection';
import { RenderSection } from '@/components/cad/RenderSection';
import { SheetMetalSection } from '@/components/cad/SheetMetalSection';
import { SimulationSection } from '@/components/cad/SimulationSection';
import { SketchSection } from '@/components/cad/SketchSection';
import { SurfaceSection } from '@/components/cad/SurfaceSection';
import { VerificationSection } from '@/components/cad/VerificationSection';
import { VersionsSection } from '@/components/cad/VersionsSection';
import { ViewportSection } from '@/components/cad/ViewportSection';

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
