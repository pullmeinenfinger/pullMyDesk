import { describe, expect, it } from 'vitest';
import { scanTsxForResidualStrings } from '../src/i18n/__tests__/residualStringScanner';

const fsSpec = 'node:fs';
const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
  readFileSync: (path: URL, enc: string) => string;
};

function readComponent(fileName: string): string {
  return fsMod.readFileSync(new URL(`../src/components/${fileName}`, import.meta.url), 'utf8');
}

describe('Tier 2: AST scanner boundary conditions & real-file false-positive resistance', () => {
  it('flags multi-span template literals and plural ternary suffixes in JSX', () => {
    const src = `
      import { useUiPreferences } from '../i18n/I18nContext';
      export function Pager({ page, total, count }: { page: number; total: number; count: number }) {
        const { t } = useUiPreferences();
        return (
          <div title={\`Page \${page} of \${total}\`}>
            <span>{\`Showing \${count} match\${count === 1 ? '' : 'es'} inside \${t.workspaceDocument}\`}</span>
          </div>
        );
      }
    `;
    const res = scanTsxForResidualStrings('Pager.tsx', src);
    const texts = res.findings.map((f) => f.text);
    expect(texts).toContain('Page');
    expect(texts).toContain('of');
    expect(texts).toContain('Showing');
    expect(texts).toContain('match');
    expect(texts).toContain('es');
    expect(texts).toContain('inside');
  });

  it('distinguishes throw new Error HTTP sentinels from English user error messages', () => {
    const src = `
      export async function loadNotices() {
        const status = 500;
        if (status >= 400) throw new Error(\`HTTP \${status}\`);
        throw new Error('Failed to parse PDF signature dictionary');
      }
    `;
    const res = scanTsxForResidualStrings('Loader.tsx', src);
    expect(res.findings.map((f) => f.text)).toEqual(['Failed to parse PDF signature dictionary']);
  });

  it('catches window.alert, window.confirm, setBusyMsg, setSuccessMsg, setStatus, and commitMutation label without leaking callback internals', () => {
    const src = `
      export function Ops({ setBusyMsg, setSuccessMsg, setStatus, commitMutation }: any) {
        setBusyMsg('Scanning pages locally...');
        setSuccessMsg('Redactions permanently burned');
        setStatus('Ready to export');
        if (window.confirm('Overwrite existing file?')) {
          window.alert('Backup saved');
        }
        commitMutation('Rotate 2 pages', () => {
          const internalOp = 'rotate-cw';
          return internalOp === 'rotate-cw';
        });
        return null;
      }
    `;
    const res = scanTsxForResidualStrings('Ops.tsx', src);
    expect(res.findings.map((f) => f.text)).toEqual([
      'Scanning pages locally...',
      'Redactions permanently burned',
      'Ready to export',
      'Overwrite existing file?',
      'Backup saved',
      'Rotate 2 pages',
    ]);
  });

  it('ignores single-token technical useState defaults while catching prose/known UI state defaults', () => {
    const src = `
      import { useState } from 'react';
      export function Modes() {
        const [mode] = useState<'dual-scroll' | 'heatmap'>('dual-scroll');
        const [corner] = useState('bottom-right');
        const [scheme] = useState('emerald');
        const [vcName] = useState('Elena Vance');
        const [sigName] = useState('My Signature');
        const [stampTitle] = useState('VERIFIED COPY');
        const [caption] = useState('SCAN TO VERIFY');
        const [reason] = useState('Local Workstation');
        return <div data-mode={mode} data-corner={corner} data-scheme={scheme}>{vcName}</div>;
      }
    `;
    const res = scanTsxForResidualStrings('Modes.tsx', src);
    expect(res.findings.map((f) => f.text)).toEqual([
      'My Signature',
      'VERIFIED COPY',
      'SCAN TO VERIFY',
      'Local Workstation',
    ]);
  });

  it('ignores <option value="..."> and <input value="..."> while checking visible option text', () => {
    const src = `
      import { useUiPreferences } from '../i18n/I18nContext';
      export function Picker() {
        const { t } = useUiPreferences();
        return (
          <>
            <input type="text" value="raw-token-id" readOnly />
            <select defaultValue="Monthly">
              <option value="Monthly">{t.btnSave}</option>
              <option value="Weekly">Weekly Summary</option>
            </select>
          </>
        );
      }
    `;
    const res = scanTsxForResidualStrings('Picker.tsx', src);
    expect(res.findings.map((f) => f.text)).toEqual(['Weekly Summary']);
  });

  it('ignores TypeScript type annotations, comparisons, string searches, console, localStorage, and style props', () => {
    const src = `
      type Tab = 'Summary View' | 'Raw Data';
      interface Config { label: 'Internal Config'; }
      export function Utils(val: string, tab: Tab) {
        console.warn('Deprecated layout call');
        localStorage.getItem('localpdf_vault_v1');
        if (val.includes('Not Embedded') || val.startsWith('Standard') || val.endsWith('Draft')) {
          return val.replace('Draft', 'Final').split(' ');
        }
        switch (tab) {
          case 'Summary View':
            return 'ok';
          case 'Raw Data':
            return 'raw';
        }
      }
    `;
    const res = scanTsxForResidualStrings('Utils.tsx', src);
    expect(res.findings).toEqual([]);
  });

  it('produces zero false positives on OpenSourceNoticesModal.tsx SPDX pills, THIRD_PARTY_NOTICES.txt, and HTTP sentinel', () => {
    const src = readComponent('OpenSourceNoticesModal.tsx');
    const res = scanTsxForResidualStrings('src/components/OpenSourceNoticesModal.tsx', src);
    const texts = res.findings.map((f) => f.text);

    for (const spdx of [
      'MIT',
      'Apache-2.0',
      'ISC',
      'SIL OFL-1.1',
      'BSD-2-Clause',
      'Zlib / 0BSD',
      'MPL-2.0 (Tauri)',
    ]) {
      expect(texts).not.toContain(spdx);
    }
    expect(texts).not.toContain('THIRD_PARTY_NOTICES.txt');
    expect(texts.some((t) => t.startsWith('HTTP'))).toBe(false);
    expect(texts).not.toContain('Escape');
  });

  it('produces zero false positives on FeatureHubModal.tsx search keywords index', () => {
    const src = readComponent('FeatureHubModal.tsx');
    const res = scanTsxForResidualStrings('src/components/FeatureHubModal.tsx', src);
    const snippets = res.findings.map((f) => f.snippet);
    expect(snippets.some((s) => s.includes('keywords:'))).toBe(false);
    expect(res.findings.map((f) => f.text)).not.toContain('Esc');
  });

  it('produces zero false positives on FontVaultModal.tsx SCRIPT_BADGE_LABELS and TESTER_PRESETS pangrams', () => {
    const src = readComponent('FontVaultModal.tsx');
    const res = scanTsxForResidualStrings('src/components/FontVaultModal.tsx', src);
    const texts = res.findings.map((f) => f.text);

    for (const badge of [
      'Latin / DE',
      'TR (ğşİı)',
      'PL / CZ',
      'Ελληνικά',
      'Кириллица',
      'العربية',
      'CJK',
      '€ ₺ £',
      'Türkçe',
      'Deutsch',
      'Ελληνικά / Кир',
    ]) {
      expect(texts).not.toContain(badge);
    }
    expect(texts.some((t) => t.includes('Pijamalı hasta'))).toBe(false);
    expect(texts.some((t) => t.includes('Zwölf Boxkämpfer'))).toBe(false);
    expect(texts.some((t) => t.includes('INV-2026-0418'))).toBe(false);
  });

  it('produces zero false positives on ArchivalAndDeskewModal.tsx f.embedStatus.includes checks and CSS class names', () => {
    const src = readComponent('ArchivalAndDeskewModal.tsx');
    const res = scanTsxForResidualStrings('src/components/ArchivalAndDeskewModal.tsx', src);
    const texts = res.findings.map((f) => f.text);

    expect(texts).not.toContain('Not Embedded');
    expect(texts).not.toContain('Standard');
    expect(texts).not.toContain('std14');
    expect(texts).not.toContain('missing');
    expect(texts).not.toContain('embedded');
  });

  it('produces zero false positives on LedgerStudioWorkspace.tsx & LedgerReportsAndReconcile.tsx canonical status/direction comparisons', () => {
    const ledgerSrc = readComponent('LedgerStudioWorkspace.tsx');
    const reconcileSrc = readComponent('LedgerReportsAndReconcile.tsx');

    const ledgerRes = scanTsxForResidualStrings('src/components/LedgerStudioWorkspace.tsx', ledgerSrc);
    const reconcileRes = scanTsxForResidualStrings(
      'src/components/LedgerReportsAndReconcile.tsx',
      reconcileSrc
    );

    const ledgerCompareLines = ledgerRes.findings.filter(
      (f) =>
        f.snippet.includes("r.direction === 'Income'") ||
        f.snippet.includes("r.status === 'Unpaid'") ||
        f.snippet.includes("status: 'Paid'")
    );
    expect(ledgerCompareLines).toEqual([]);

    const reconcileCompareLines = reconcileRes.findings.filter(
      (f) => f.snippet.includes("m.status === 'high'") || f.snippet.includes("m.status === 'medium'")
    );
    expect(reconcileCompareLines).toEqual([]);
  });

  it('produces zero false positives on PageOverviewGrid.tsx --thumb-min CSS variable and console.error', () => {
    const src = readComponent('PageOverviewGrid.tsx');
    const res = scanTsxForResidualStrings('src/components/PageOverviewGrid.tsx', src);
    const texts = res.findings.map((f) => f.text);

    expect(texts).not.toContain('--thumb-min');
    expect(texts.some((t) => t.includes('Thumbnail render error'))).toBe(false);
  });
});
