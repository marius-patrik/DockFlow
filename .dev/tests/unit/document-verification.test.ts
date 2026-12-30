import { describe, expect, test } from 'bun:test';
import { auditParityChecklist } from '../../../packages/client/src/lib/document/audit-parity-checklist';
import { canonicalizeXml } from '../../../packages/client/src/lib/document/canonicalize-xml';
import { countXmlElements } from '../../../packages/client/src/lib/document/count-xml-elements';
import { diffPageImages } from '../../../packages/client/src/lib/document/diff-page-images';
import { diffPageSets } from '../../../packages/client/src/lib/document/diff-page-sets';
import { diffXmlParts } from '../../../packages/client/src/lib/document/diff-xml-parts';
import { extractXmlText } from '../../../packages/client/src/lib/document/extract-xml-text';
import { fixtureCoverage } from '../../../packages/client/src/lib/document/fixture-coverage';
import { fixturePlainText } from '../../../packages/client/src/lib/document/fixture-plain-text';
import { missingMarkers } from '../../../packages/client/src/lib/document/missing-markers';
import { selectRegressionSuites } from '../../../packages/client/src/lib/document/select-regression-suites';
import {
  DOCUMENT_PARITY_SECTIONS,
  FIXTURE_CORPUS,
} from '../../../packages/client/src/lib/document/verification';

describe('verification §24 fixture corpus', () => {
  test('covers every parity section exactly once', () => {
    const coverage = fixtureCoverage();
    expect(coverage.totalSections).toBe(24);
    expect(coverage.fixtureCount).toBe(24);
    expect(coverage.missingSections).toEqual([]);
    expect(coverage.duplicateSections).toEqual([]);
    expect(coverage.complete).toBe(true);
    expect(DOCUMENT_PARITY_SECTIONS).toHaveLength(24);
  });
  test('coverage reports missing and duplicate sections', () => {
    const broken = [...FIXTURE_CORPUS.slice(1), FIXTURE_CORPUS[1] as (typeof FIXTURE_CORPUS)[0]];
    const coverage = fixtureCoverage(broken);
    expect(coverage.missingSections).toEqual([1]);
    expect(coverage.duplicateSections).toEqual([2]);
    expect(coverage.complete).toBe(false);
  });
  test('every fixture carries its expected markers in plain text', () => {
    for (const item of FIXTURE_CORPUS) {
      expect(missingMarkers(item, fixturePlainText(item))).toEqual([]);
      expect(item.features.length).toBeGreaterThan(0);
    }
  });
  test('missing markers are named, not counted away', () => {
    const item = FIXTURE_CORPUS[1] as (typeof FIXTURE_CORPUS)[0];
    expect(missingMarkers(item, 'bold only')).toEqual(['italic', 'strike']);
  });
});

describe('verification §24 round-trip XML diff', () => {
  test('canonicalize strips declaration, volatile attrs, sorts attributes', () => {
    const xml =
      '<?xml version="1.0"?><w:p w:rsidR="00A" w14:paraId="1"><w:r><w:t>Hi</w:t></w:r></w:p>';
    expect(canonicalizeXml(xml)).toBe('<w:p><w:r><w:t>Hi</w:t></w:r></w:p>');
    expect(canonicalizeXml('<a b="2" a="1"/>')).toBe('<a a="1" b="2"/>');
    expect(canonicalizeXml('<a>  <b/> </a>')).toBe('<a><b/></a>');
  });
  test('identical part maps diff identical despite serialisation noise', () => {
    const before = { 'word/document.xml': '<w:p w:rsidR="1"><w:t>Same</w:t></w:p>' };
    const after = { 'word/document.xml': '<w:p  w:rsidR="9" ><w:t>Same</w:t></w:p>' };
    const diff = diffXmlParts(before, after);
    expect(diff.identical).toBe(true);
    expect(diff.similarity).toBe(1);
    expect(diff.changedParts).toEqual([]);
  });
  test('changed, added and removed parts are reported with text deltas', () => {
    const diff = diffXmlParts(
      {
        'word/document.xml': '<w:p><w:t>Hello world</w:t></w:p>',
        'word/styles.xml': '<w:styles/>',
        'word/old.xml': '<w:old>gone</w:old>',
      },
      {
        'word/document.xml': '<w:p><w:t>Hello Dockflow</w:t><w:br/></w:p>',
        'word/styles.xml': '<w:styles/>',
        'word/new.xml': '<w:new>fresh</w:new>',
      },
    );
    expect(diff.identical).toBe(false);
    expect(diff.changedParts.sort()).toEqual(['word/document.xml', 'word/new.xml', 'word/old.xml']);
    const document = diff.parts.find((part) => part.part === 'word/document.xml');
    expect(document?.status).toBe('changed');
    expect(document?.textAdded).toEqual(['Dockflow']);
    expect(document?.textRemoved).toEqual(['world']);
    expect(document?.elementDelta['w:br']).toBe(1);
    expect(diff.parts.find((part) => part.part === 'word/new.xml')?.status).toBe('added');
    expect(diff.parts.find((part) => part.part === 'word/old.xml')?.status).toBe('removed');
    expect(diff.similarity).toBeCloseTo(0.25);
  });
  test('extract text and element histogram', () => {
    const xml = '<w:p><w:r><w:t>Fish &amp; chips</w:t></w:r><w:r><w:t>twice</w:t></w:r></w:p>';
    expect(extractXmlText(xml)).toBe('Fish & chips twice');
    expect(countXmlElements(xml)).toEqual({ 'w:p': 1, 'w:r': 2, 'w:t': 2 });
  });
});

describe('verification §24 visual diff', () => {
  const page = (fill: number, width = 4, height = 4) => ({
    width,
    height,
    rgba: new Array(width * height * 4).fill(fill),
  });
  test('identical pages pass, inverted pages fail', () => {
    expect(diffPageImages(page(255), page(255)).pass).toBe(true);
    const inverted = diffPageImages(page(255), page(0));
    expect(inverted.pass).toBe(false);
    expect(inverted.differingRatio).toBe(1);
    expect(inverted.meanAbsoluteError).toBe(255);
  });
  test('anti-aliasing noise within channel tolerance passes', () => {
    const noisy = page(255);
    noisy.rgba[0] = 245;
    const diff = diffPageImages(page(255), noisy);
    expect(diff.differingPixels).toBe(0);
    expect(diff.pass).toBe(true);
  });
  test('dimension mismatch fails even with identical overlap', () => {
    expect(diffPageImages(page(255), page(255, 2, 4)).pass).toBe(false);
  });
  test('page sets require aligned page counts', () => {
    expect(diffPageSets([page(1), page(2)], [page(1), page(2)]).pass).toBe(true);
    const short = diffPageSets([page(1), page(2)], [page(1)]);
    expect(short.samePageCount).toBe(false);
    expect(short.pass).toBe(false);
  });
});

describe('verification §24 named-verification gate + regression selection', () => {
  test('checked boxes without named evidence are flagged', () => {
    const audit = auditParityChecklist(
      [
        '- [x] Bold — unit-tested 2026-12-28',
        '- [x] Italic',
        '- [ ] Underline',
        '- [x] Strike — fixture s02-home',
      ].join('\n'),
    );
    expect(audit.checked).toBe(3);
    expect(audit.open).toBe(1);
    expect(audit.unnamed).toEqual(['Italic']);
    expect(audit.pass).toBe(false);
  });
  test('engine changes select document suites, fail closed on unknown', () => {
    expect(selectRegressionSuites(['packages/client/src/lib/document/verification.ts'])).toEqual([
      'document-unit',
      'document-verification',
      'typecheck',
    ]);
    expect(selectRegressionSuites(['packages/server/src/document-tools.ts'])).toContain(
      'document-smoke',
    );
    expect(
      selectRegressionSuites([
        'packages/client/src/components/document/DocumentVerificationBar.tsx',
      ]),
    ).toContain('lint');
    expect(selectRegressionSuites(['README.md'])).toEqual([
      'document-unit',
      'document-verification',
    ]);
    expect(selectRegressionSuites([])).toEqual([]);
  });
});
