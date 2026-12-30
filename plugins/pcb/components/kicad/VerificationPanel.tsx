import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { getPcbHost } from '../pcb-host/get-pcb-host';

/**
 * Verification sub-editor (slice 20, §14/§15): run the fixture
 * harness (round-trip fidelity, ERC/DRC fixture comparison, golden
 * manufacturing outputs, SVG visual diff) and round-trip any KiCad
 * file with its fidelity report shown verbatim.
 */
export function VerificationPanel() {
  const trpc = getPcbHost().usePcbApi();
  const run = useMutation(trpc.kicad.verify.run.mutationOptions());
  const roundTrip = useMutation(trpc.kicad.verify.roundTrip.mutationOptions());
  const fixtures = useQuery(trpc.kicad.verify.fixtures.queryOptions());
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileReport, setFileReport] = useState('');

  const onFile = async (file: File) => {
    const text = await file.text();
    const report = await roundTrip.mutateAsync({ name: file.name, text });
    setFileReport(
      [
        `${report.name}: ${report.info.kind}, format ${report.info.version ?? '—'}` +
          `${report.info.kicadMajor ? ` (KiCad ${report.info.kicadMajor})` : ''}, ` +
          `generator ${report.info.generator ?? '—'}`,
        `ok=${report.ok} uuidsStable=${report.uuidsStable} ` +
          `unknownPreserved=${report.unknownNodesPreserved} ` +
          `nanometrePrecision=${report.nanometrePrecision} ` +
          `diacriticsPreserved=${report.diacriticsPreserved}`,
        `inventory before ${JSON.stringify(report.before)}`,
        `inventory after  ${JSON.stringify(report.after)}`,
        ...report.upgrade.notes,
        ...report.errors,
      ].join('\n'),
    );
  };

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => run.mutate()} disabled={run.isPending}>
          Run verification harness
        </Button>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          Round-trip a KiCad file…
        </Button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".kicad_sch,.kicad_pcb,.kicad_pro,.kicad_sym,.kicad_mod,.kicad_dru,.kicad_wks"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void onFile(file);
            event.target.value = '';
          }}
        />
        {run.data ? (
          <span>
            {run.data.passed} passed, {run.data.failed} failed
          </span>
        ) : null}
      </div>
      {fixtures.data ? (
        <div>
          <h3 className="font-medium">Fixture corpus</h3>
          <ul className="list-disc ps-5">
            {fixtures.data.map((fixture) => (
              <li key={fixture.name}>
                {fixture.name} ({fixture.bytes} bytes) — {fixture.verifies}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fileReport ? (
        <pre className="whitespace-pre-wrap rounded border p-2">{fileReport}</pre>
      ) : null}
      {run.data ? (
        <div className="space-y-1">
          {run.data.checks.map((check) => (
            <div key={check.id} className="rounded border p-2">
              <span className={check.pass ? 'text-success' : 'text-destructive'}>
                {check.pass ? 'PASS' : 'FAIL'}
              </span>{' '}
              {check.label}
              <div className="text-muted-foreground break-all">{check.detail}</div>
            </div>
          ))}
          <h3 className="pt-2 font-medium">Golden outputs</h3>
          <ul className="list-disc ps-5">
            {run.data.golden.map((entry) => (
              <li key={entry.name}>
                {entry.name} #{entry.actualHash} {entry.match ? '(match)' : '(DIFFERS)'}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
