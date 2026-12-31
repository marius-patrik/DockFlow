import type {
  CadApi,
  CadMutationProcedure,
  CadOutputs,
  CadPcbHelpers,
  CadQueryProcedure,
} from '@dockflow/plugin-cad/components/cad-host/cad-host-types';
import { registerCadHost } from '@dockflow/plugin-cad/components/cad-host/register-cad-host';
import { exportIdf, exportStep } from '@dockflow/plugin-pcb/functions/interchange';
import { boardOutline, componentHeight } from '@dockflow/plugin-pcb/functions/view3d';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import {
  contrastRatio,
  hexToRgb,
  nextListIndex,
  reducedMotionDecision,
  typeaheadIndex,
} from '@/lib/music-accessibility';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the cad plugin's host (session,
 * tRPC cad API, injected plugin-pcb board functions and
 * music-accessibility helpers): the CAD panel lives in
 * @dockflow/plugin-cad and imports @dockflow/lib directly, never
 * the client. Imported by the panel registry before the plugin
 * module, so registration happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey keep the shell's cache
 * keys. The compile-time checks assert every declared procedure
 * name against the real router's cad namespace (flat plus the
 * collaboration/documents/export/import/versioning sub-routers),
 * so router drift fails typecheck here instead of at runtime.
 * Answers are the engines' own shapes; the plugin declares the
 * fields it reads, so the adapters cast each procedure once. The
 * pcb helpers cast once for the same reason: the plugin declares
 * the board fields the electronics engine reads.
 */
type DeclaredFlat = Exclude<
  keyof CadOutputs,
  'collaboration' | 'documents' | 'export' | 'import' | 'versioning'
>;
type RouterCad = keyof RouterOutputs['cad'];
type DeclaredCollaboration = keyof CadOutputs['collaboration'];
type RouterCollaboration = keyof RouterOutputs['cad']['collaboration'];
type DeclaredDocuments = keyof CadOutputs['documents'];
type RouterDocuments = keyof RouterOutputs['cad']['documents'];
type DeclaredExport = keyof CadOutputs['export'];
type RouterExport = keyof RouterOutputs['cad']['export'];
type DeclaredImport = keyof CadOutputs['import'];
type RouterImport = keyof RouterOutputs['cad']['import'];
type DeclaredVersioning = keyof CadOutputs['versioning'];
type RouterVersioning = keyof RouterOutputs['cad']['versioning'];

// Every declared procedure exists on the router.
type NamesCheck = DeclaredFlat extends RouterCad ? true : never;
type CollaborationNamesCheck = DeclaredCollaboration extends RouterCollaboration ? true : never;
type DocumentsNamesCheck = DeclaredDocuments extends RouterDocuments ? true : never;
type ExportNamesCheck = DeclaredExport extends RouterExport ? true : never;
type ImportNamesCheck = DeclaredImport extends RouterImport ? true : never;
type VersioningNamesCheck = DeclaredVersioning extends RouterVersioning ? true : never;
const procedureChecks: [
  NamesCheck,
  CollaborationNamesCheck,
  DocumentsNamesCheck,
  ExportNamesCheck,
  ImportNamesCheck,
  VersioningNamesCheck,
] = [true, true, true, true, true, true];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): CadQueryProcedure<I, O> {
  return procedure as CadQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): CadMutationProcedure<I, O> {
  return procedure as CadMutationProcedure<I, O>;
}

registerCadHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  pcb: {
    boardOutline: boardOutline as unknown as CadPcbHelpers['boardOutline'],
    componentHeight,
    exportIdf: exportIdf as unknown as CadPcbHelpers['exportIdf'],
    exportStep: exportStep as unknown as CadPcbHelpers['exportStep'],
  },
  music: {
    contrastRatio,
    hexToRgb,
    reducedMotionDecision,
    nextListIndex,
    typeaheadIndex,
  },
  useCadApi: () => {
    const trpc = useTRPC();
    return useMemo<CadApi>(
      () => ({
        cad: {
          camJob: query(trpc.cad.camJob),
          generativeJob: query(trpc.cad.generativeJob),
          get: query(trpc.cad.get),
          kernelStatus: query(trpc.cad.kernelStatus),
          list: query(trpc.cad.list),
          renderJob: query(trpc.cad.renderJob),
          sheetMetalRules: query(trpc.cad.sheetMetalRules),
          animationCaptureJoint: mutation(trpc.cad.animationCaptureJoint),
          animationFrame: mutation(trpc.cad.animationFrame),
          animationPublish: mutation(trpc.cad.animationPublish),
          assemblyAnalysis: mutation(trpc.cad.assemblyAnalysis),
          batchPlan: mutation(trpc.cad.batchPlan),
          camAdditive: mutation(trpc.cad.camAdditive),
          camCancel: mutation(trpc.cad.camCancel),
          camCutting: mutation(trpc.cad.camCutting),
          camExportTools: mutation(trpc.cad.camExportTools),
          camImportTools: mutation(trpc.cad.camImportTools),
          camInspection: mutation(trpc.cad.camInspection),
          camPost: mutation(trpc.cad.camPost),
          camProbeOffset: mutation(trpc.cad.camProbeOffset),
          camSetupSheet: mutation(trpc.cad.camSetupSheet),
          camSimulate: mutation(trpc.cad.camSimulate),
          camStart: mutation(trpc.cad.camStart),
          create: mutation(trpc.cad.create),
          customisationAddIn: mutation(trpc.cad.customisationAddIn),
          drawingExport: mutation(trpc.cad.drawingExport),
          drawingGenerate: mutation(trpc.cad.drawingGenerate),
          drawingPrintCheck: mutation(trpc.cad.drawingPrintCheck),
          drawingRenumberBalloons: mutation(trpc.cad.drawingRenumberBalloons),
          electronicsCooling: mutation(trpc.cad.electronicsCooling),
          electronicsExchange: mutation(trpc.cad.electronicsExchange),
          electronicsFit: mutation(trpc.cad.electronicsFit),
          electronicsImportBoard: mutation(trpc.cad.electronicsImportBoard),
          electronicsOutline: mutation(trpc.cad.electronicsOutline),
          electronicsPullOutline: mutation(trpc.cad.electronicsPullOutline),
          exportStep: mutation(trpc.cad.exportStep),
          generativeCancel: mutation(trpc.cad.generativeCancel),
          generativeOutcomeToDesign: mutation(trpc.cad.generativeOutcomeToDesign),
          generativeStart: mutation(trpc.cad.generativeStart),
          importStep: mutation(trpc.cad.importStep),
          recompute: mutation(trpc.cad.recompute),
          renderCancel: mutation(trpc.cad.renderCancel),
          renderScene: mutation(trpc.cad.renderScene),
          renderStart: mutation(trpc.cad.renderStart),
          renderTurntable: mutation(trpc.cad.renderTurntable),
          save: mutation(trpc.cad.save),
          scriptRun: mutation(trpc.cad.scriptRun),
          sheetMetalFlatPattern: mutation(trpc.cad.sheetMetalFlatPattern),
          simulationConvergence: mutation(trpc.cad.simulationConvergence),
          simulationReport: mutation(trpc.cad.simulationReport),
          simulationSolve: mutation(trpc.cad.simulationSolve),
          solveSketch: mutation(trpc.cad.solveSketch),
          verificationRun: mutation(trpc.cad.verificationRun),
          collaboration: {
            notifications: query(trpc.cad.collaboration.notifications),
            sharedWithMe: query(trpc.cad.collaboration.sharedWithMe),
            state: query(trpc.cad.collaboration.state),
            commentAdd: mutation(trpc.cad.collaboration.commentAdd),
            commentDelete: mutation(trpc.cad.collaboration.commentDelete),
            commentReply: mutation(trpc.cad.collaboration.commentReply),
            commentResolve: mutation(trpc.cad.collaboration.commentResolve),
            createLink: mutation(trpc.cad.collaboration.createLink),
            lockAcquire: mutation(trpc.cad.collaboration.lockAcquire),
            lockRelease: mutation(trpc.cad.collaboration.lockRelease),
            offlineSync: mutation(trpc.cad.collaboration.offlineSync),
            presence: mutation(trpc.cad.collaboration.presence),
            revokeLink: mutation(trpc.cad.collaboration.revokeLink),
            revokeShare: mutation(trpc.cad.collaboration.revokeShare),
            setShareRole: mutation(trpc.cad.collaboration.setShareRole),
            share: mutation(trpc.cad.collaboration.share),
          },
          documents: {
            library: query(trpc.cad.documents.library),
            recoveryStatus: query(trpc.cad.documents.recoveryStatus),
            clearRecent: mutation(trpc.cad.documents.clearRecent),
            createFromTemplate: mutation(trpc.cad.documents.createFromTemplate),
            open: mutation(trpc.cad.documents.open),
            purge: mutation(trpc.cad.documents.purge),
            recoveryDiscard: mutation(trpc.cad.documents.recoveryDiscard),
            recoveryRestore: mutation(trpc.cad.documents.recoveryRestore),
            recoverySave: mutation(trpc.cad.documents.recoverySave),
            removeFromRecent: mutation(trpc.cad.documents.removeFromRecent),
            restore: mutation(trpc.cad.documents.restore),
            saveCopy: mutation(trpc.cad.documents.saveCopy),
            setPinned: mutation(trpc.cad.documents.setPinned),
            trash: mutation(trpc.cad.documents.trash),
            updateMeta: mutation(trpc.cad.documents.updateMeta),
          },
          export: {
            catalogue: query(trpc.cad.export.catalogue),
            batch: mutation(trpc.cad.export.batch),
            bom: mutation(trpc.cad.export.bom),
            camSetupSheet: mutation(trpc.cad.export.camSetupSheet),
            drawingPdf: mutation(trpc.cad.export.drawingPdf),
            flatPattern: mutation(trpc.cad.export.flatPattern),
            model: mutation(trpc.cad.export.model),
            parameters: mutation(trpc.cad.export.parameters),
            simulationReport: mutation(trpc.cad.export.simulationReport),
            sketchDxf: mutation(trpc.cad.export.sketchDxf),
          },
          import: {
            catalogue: query(trpc.cad.import.catalogue),
            insertComponent: mutation(trpc.cad.import.insertComponent),
            insertStandardPart: mutation(trpc.cad.import.insertStandardPart),
            inspect: mutation(trpc.cad.import.inspect),
            intoDesign: mutation(trpc.cad.import.intoDesign),
          },
          versioning: {
            compare: query(trpc.cad.versioning.compare),
            list: query(trpc.cad.versioning.list),
            mergePreview: query(trpc.cad.versioning.mergePreview),
            preview: query(trpc.cad.versioning.preview),
            references: query(trpc.cad.versioning.references),
            whereUsed: query(trpc.cad.versioning.whereUsed),
            annotate: mutation(trpc.cad.versioning.annotate),
            branch: mutation(trpc.cad.versioning.branch),
            merge: mutation(trpc.cad.versioning.merge),
            pinReference: mutation(trpc.cad.versioning.pinReference),
            restore: mutation(trpc.cad.versioning.restore),
            snapshot: mutation(trpc.cad.versioning.snapshot),
            updateReferences: mutation(trpc.cad.versioning.updateReferences),
          },
        },
      }),
      [trpc],
    );
  },
});
