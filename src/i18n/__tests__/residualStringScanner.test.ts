import { describe, expect, it } from 'vitest';
import { TRANSLATIONS } from '../translations';
import {
  auditDictionaries,
  collectDictionaryKeyUsages,
  isAllowlistedUiString,
  scanTsxForResidualStrings,
} from './residualStringScanner';

describe('residualStringScanner — AST true positives', () => {
  it('detects JsxText, UI attributes, expressions, templates, ternaries, plural suffixes, and logical fallbacks', () => {
    const src = `
      import React from 'react';
      export const Sample: React.FC<{ busy: boolean; count: number; label: string }> = ({ busy, count, label }) => (
        <div title="Panel tooltip" aria-label="Close dialog" data-testid="keep-me">
          <h3>Document Overview</h3>
          <input placeholder="Search pages..." aria-placeholder="Type keyword" aria-valuetext="Fifty percent" />
          <img src="/logo.png" alt="Company logo" />
          <CustomCard areaName="PDF Single Viewer" subtitle="Subtitle copy" emptyMessage="Nothing found" tooltip="Extra tip" label="Card title" />
          <span>{busy ? 'Importing...' : 'Ready'}</span>
          <span>{count} item{count > 1 ? 's' : ''}</span>
          <span>{\`Page \${count} of \${label}\`}</span>
          <span>{label || 'Signature Preview'}</span>
          <span>{label ?? 'Fallback Text'}</span>
          {busy && 'Working on document'}
        </div>
      );
    `;
    const res = scanTsxForResidualStrings('Sample.tsx', src);
    expect(res.hasI18nBinding).toBe(false);

    const texts = res.findings.map((f) => f.text);
    expect(texts).toContain('Panel tooltip');
    expect(texts).toContain('Close dialog');
    expect(texts).toContain('Document Overview');
    expect(texts).toContain('Search pages...');
    expect(texts).toContain('Type keyword');
    expect(texts).toContain('Fifty percent');
    expect(texts).toContain('Company logo');
    expect(texts).toContain('PDF Single Viewer');
    expect(texts).toContain('Subtitle copy');
    expect(texts).toContain('Nothing found');
    expect(texts).toContain('Extra tip');
    expect(texts).toContain('Card title');
    expect(texts).toContain('Importing...');
    expect(texts).toContain('Ready');
    expect(texts).toContain('s');
    expect(texts).toContain('Page');
    expect(texts).toContain('of');
    expect(texts).toContain('Signature Preview');
    expect(texts).toContain('Fallback Text');
    expect(texts).toContain('Working on document');
    expect(texts).not.toContain('keep-me');
  });

  it('detects UI feedback/mutation calls and multi-word throw new Error while skipping HTTP sentinels', () => {
    const src = `
      import { useUiPreferences } from '../i18n/I18nContext';
      export function Actions({ onToast, showToast, setErrorMsg, setImportError, commitMutation }: any) {
        const { t } = useUiPreferences();
        const run = async () => {
          onToast('Exported crisp vector QR');
          showToast('Saved locally');
          setErrorMsg('Please draw your signature first.');
          setImportError('Invalid font binary');
          commitMutation('Delete selected pages', () => {
            const internal = 'do_not_flag_callback_internal_id';
            return internal;
          });
          if (false) window.alert('Are you sure?');
          if (false) throw new Error(\`HTTP \${404}\`);
          throw new Error('Could not decrypt PDF file');
        };
        return <button onClick={run}>{t.btnSave}</button>;
      }
    `;
    const res = scanTsxForResidualStrings('Actions.tsx', src);
    expect(res.hasI18nBinding).toBe(true);
    const texts = res.findings.map((f) => f.text);
    expect(texts).toEqual([
      'Exported crisp vector QR',
      'Saved locally',
      'Please draw your signature first.',
      'Invalid font binary',
      'Delete selected pages',
      'Are you sure?',
      'Could not decrypt PDF file',
    ]);
  });

  it('detects module-level option arrays, bare prompt arrays, inline tuples, and UI-bound useState defaults', () => {
    const src = `
      import React, { useState } from 'react';
      const INK_COLORS = [
        { label: 'Midnight Ink', value: '#0f172a' },
        { label: 'Royal Blue', value: '#1d4ed8' },
      ];
      const QUICK_QA_PROMPTS = [
        'What are the payment terms and due date?',
        'Confidentiality, liability, or warranty obligations?',
      ];
      const STAMP_LABELS = {
        check: 'Checkmark',
        date: "Today's Date",
      };
      export function Creator() {
        const [name, setName] = useState('My Signature');
        const [caption, setCaption] = useState('SCAN TO VERIFY');
        const [stamp, setStamp] = useState({
          preset: 'APPROVED',
          customTitle: 'VERIFIED COPY',
          subtitleName: 'Authorized Sign-Off',
          colorScheme: 'emerald',
        });
        const [reason] = useState('I approve this document');
        return (
          <div>
            {[['cursive', 'Handwritten Script'], ['serif-italic', 'Executive Serif']].map(([id, lbl]) => (
              <span key={id}>{lbl}</span>
            ))}
          </div>
        );
      }
    `;
    const res = scanTsxForResidualStrings('Creator.tsx', src);
    const texts = res.findings.map((f) => f.text);
    expect(texts).toContain('Midnight Ink');
    expect(texts).toContain('Royal Blue');
    expect(texts).toContain('What are the payment terms and due date?');
    expect(texts).toContain('Confidentiality, liability, or warranty obligations?');
    expect(texts).toContain('Checkmark');
    expect(texts).toContain("Today's Date");
    expect(texts).toContain('My Signature');
    expect(texts).toContain('SCAN TO VERIFY');
    expect(texts).toContain('VERIFIED COPY');
    expect(texts).toContain('Authorized Sign-Off');
    expect(texts).toContain('I approve this document');
    expect(texts).toContain('Handwritten Script');
    expect(texts).toContain('Executive Serif');
    // Technical IDs must not be flagged
    expect(texts).not.toContain('APPROVED');
    expect(texts).not.toContain('emerald');
    expect(texts).not.toContain('cursive');
    expect(texts).not.toContain('serif-italic');
  });
});

describe('residualStringScanner — false positive immunity', () => {
  it('ignores non-UI AST subtrees, CSS vars, SVG attrs, equality/includes checks, keywords, SPDX pills, and pangram fixtures', () => {
    const src = `
      import React, { useState } from 'react';
      import { useUiPreferences } from '../i18n/I18nContext';

      type ModeType = 'Overview' | 'Viewer' | 'Edit';
      interface RowData {
        status: 'Paid' | 'Unpaid';
        direction: 'Income' | 'Expense';
        embedStatus: 'Standard 14 (Not Embedded)' | 'Embedded';
      }

      const SCRIPT_BADGE_LABELS = {
        latin: 'Latin / DE',
        turkish: 'TR (ğşİı)',
        greek: 'Ελληνικά',
        cyrillic: 'Кириллица',
      };

      const TESTER_PRESETS = [
        { label: 'Türkçe', text: 'İstanbul Şişli · Pijamalı hasta yağız şoföre çabucak güvendi' },
        { label: 'Deutsch', text: 'Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich' },
      ];

      export function SafeComponent({ r, f, mode }: { r: RowData; f: RowData; mode: ModeType }) {
        const { t } = useUiPreferences();
        const [viewMode] = useState<'dual-scroll' | 'heatmap'>('dual-scroll');
        const features = [{ title: t.hubTitle, keywords: 'grid pages reorder rotate duplicate delete sayfalar' }];
        console.error('Thumbnail render error:', mode);
        localStorage.setItem('localpdf_locale_v1', 'en');
        const isPaid = r.status === 'Paid' || r.direction === 'Income';
        const pillClass = f.embedStatus.includes('Not Embedded')
          ? f.embedStatus.includes('Standard')
            ? 'std14'
            : 'missing'
          : 'embedded';
        if (mode.startsWith('Over') || mode.endsWith('er')) {
          // noop
        }
        switch (mode) {
          case 'Overview':
            break;
        }
        return (
          <div
            className={\`overview-grid \${pillClass}\`}
            style={{ '--thumb-min': '180px', color: '#0f172a' } as React.CSSProperties}
            data-mode={viewMode}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeDasharray="4 2">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
            </svg>
            <span className="notices-pill">MIT</span>
            <span className="notices-pill">Apache-2.0</span>
            <span className="notices-pill">ISC</span>
            <span className="notices-pill">SIL OFL-1.1</span>
            <span className="notices-pill">BSD-2-Clause</span>
            <span className="notices-pill">Zlib / 0BSD</span>
            <span className="notices-pill">MPL-2.0 (Tauri)</span>
            <span>THIRD_PARTY_NOTICES.txt</span>
            <span>PDF/A</span>
            <span>CMYK</span>
            <span>DPI</span>
            <span>300 DPI</span>
            <span>3 mm</span>
            <span>100%</span>
            <span>Ctrl+K</span>
            <span>Strg+K</span>
            <span>Esc</span>
            <select defaultValue="Monthly">
              <option value="Monthly">{t.btnSave}</option>
            </select>
            <span>{isPaid ? t.sigVerified : features[0].title}</span>
          </div>
        );
      }
    `;
    const res = scanTsxForResidualStrings('SafeComponent.tsx', src);
    expect(res.hasI18nBinding).toBe(true);
    expect(res.findings).toEqual([]);
  });

  it('correctly classifies allowlisted technical tokens vs real English prose', () => {
    expect(isAllowlistedUiString('PDF/A-2b')).toBe(true);
    expect(isAllowlistedUiString('PKCS#7')).toBe(true);
    expect(isAllowlistedUiString('Alt+Up/Down')).toBe(true);
    expect(isAllowlistedUiString('24 pt')).toBe(true);
    expect(isAllowlistedUiString('application/pdf')).toBe(true);
    expect(isAllowlistedUiString('--thumb-min')).toBe(true);
    expect(isAllowlistedUiString('in this document')).toBe(false);
    expect(isAllowlistedUiString('Save PDF Changes')).toBe(false);
  });
});

describe('collectDictionaryKeyUsages & auditDictionaries', () => {
  it('collects direct t.<key>, context.t.<key>, and bracket accesses while ignoring shadowed callback parameters', () => {
    const src = `
      export function Demo({ ctx, tracks, tools }: any) {
        const { t } = useUiPreferences();
        tracks.forEach((t: any) => t.stop());
        return (
          <div title={ctx.t.errTitle}>
            {t.btnSave}
            {t['modeOverview']}
            {tools.map((t: any) => <span key={t.id}>{t.tip}</span>)}
          </div>
        );
      }
    `;
    const usages = collectDictionaryKeyUsages('Demo.tsx', src);
    expect(usages.map((u) => u.key)).toEqual(['errTitle', 'btnSave', 'modeOverview']);
  });

  it('detects missing, extra, empty, placeholder, brace, punctuation, copy, and English leak defects on synthetic dictionaries', () => {
    const report = auditDictionaries({
      en: {
        greeting: 'Hello {name}!',
        emptyTest: 'Click to open',
        copyTest: 'Save Document',
        leakTest: 'Choose a file',
        extraCheck: 'Done.',
        validCognate: 'OCR',
      },
      tr: {
        greeting: 'Merhaba {user}', // placeholder mismatch + punctuation mismatch
        emptyTest: '   ', // empty
        copyTest: 'Save Document', // verbatim untranslated copy
        leakTest: 'Bir dosya with seçin', // leaked English 'with'
        extraCheck: 'Tamam.',
        validCognate: 'OCR',
        bogusExtraKey: 'Fazla',
      },
      de: {
        // missing extraCheck
        greeting: 'Hallo {name', // malformed brace + placeholder mismatch + punctuation mismatch
        emptyTest: 'Öffnen',
        copyTest: 'Dokument speichern',
        leakTest: 'Bitte please enter Datei', // leaked English 'please enter'
        validCognate: 'OCR',
      },
    });

    expect(report.missingKeys).toEqual([{ locale: 'de', key: 'extraCheck' }]);
    expect(report.extraKeys).toEqual([{ locale: 'tr', key: 'bogusExtraKey' }]);
    expect(report.emptyKeys).toEqual([{ locale: 'tr', key: 'emptyTest' }]);
    expect(report.placeholderMismatches.map((p) => `${p.locale}.${p.key}`)).toEqual([
      'tr.greeting',
      'de.greeting',
    ]);
    expect(report.malformedBraceKeys).toEqual([
      { locale: 'de', key: 'greeting', value: 'Hallo {name' },
    ]);
    expect(report.punctuationMismatches.map((p) => `${p.locale}.${p.key}`)).toEqual([
      'tr.greeting',
      'de.greeting',
    ]);
    expect(report.untranslatedCopyKeys).toEqual([
      { locale: 'tr', key: 'copyTest', value: 'Save Document' },
    ]);
    expect(report.leakedEnglishPhraseKeys.map((l) => `${l.locale}.${l.key}`)).toEqual([
      'tr.leakTest',
      'de.leakTest',
    ]);
  });

  it('passes all structural, placeholder, brace, copy, and English-leak checks on live TRANSLATIONS', () => {
    const report = auditDictionaries(
      TRANSLATIONS as unknown as Record<string, Record<string, string>>
    );
    expect(report.missingKeys).toEqual([]);
    expect(report.extraKeys).toEqual([]);
    expect(report.emptyKeys).toEqual([]);
    expect(report.placeholderMismatches).toEqual([]);
    expect(report.malformedBraceKeys).toEqual([]);
    expect(report.untranslatedCopyKeys).toEqual([]);
    expect(report.leakedEnglishPhraseKeys).toEqual([]);
  });
});
