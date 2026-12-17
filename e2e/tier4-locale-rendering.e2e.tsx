import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UiPreferencesContext, type UiPreferencesContextValue } from '../src/i18n/I18nContext';
import { TRANSLATIONS, formatI18n, type AppLocale } from '../src/i18n/translations';
import { FeatureHubModal } from '../src/components/FeatureHubModal';
import { DocumentTabBar } from '../src/components/DocumentTabBar';
import { OpenSourceNoticesModal } from '../src/components/OpenSourceNoticesModal';
import {
  StudioSuspenseFallback,
  WorkspaceErrorBoundary,
} from '../src/components/WorkspaceErrorBoundary';
import { DynamicStampModal } from '../src/components/CompareAndStampsModal';
import { RedactionRibbon, RedactionSurface } from '../src/components/RedactionOverlay';
import { QrStudioModal } from '../src/components/QrStudioModal';
import { SignatureCreatorModal } from '../src/components/SignatureCreatorModal';

const LOCALES: AppLocale[] = ['en', 'tr', 'de'];

function makeCtx(locale: AppLocale): UiPreferencesContextValue {
  return {
    locale,
    setLocale: () => {},
    t: TRANSLATIONS[locale],
    fmt: formatI18n,
    theme: 'light',
    setTheme: () => {},
    toggleTheme: () => {},
  };
}

function renderInLocale(locale: AppLocale, node: React.ReactElement): string {
  return renderToStaticMarkup(
    <UiPreferencesContext.Provider value={makeCtx(locale)}>{node}</UiPreferencesContext.Provider>
  );
}

function assertNoRawPlaceholderLeaks(html: string, label: string) {
  // 1. Inspect visible text content between tags
  const textOnly = html.replace(/<[^>]+>/g, ' ');
  const leakedTokens = textOnly.match(/\{[a-zA-Z0-9_]+\}/g);
  expect(leakedTokens, `Raw placeholder token leaked in text of ${label}`).toBeNull();

  // 2. Inspect UI HTML attributes (title, placeholder, aria-label, alt, aria-placeholder, aria-valuetext)
  const uiAttrRe =
    /\b(?:title|placeholder|aria-label|alt|aria-placeholder|aria-valuetext)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  const leakedAttrTokens: string[] = [];
  for (const match of html.matchAll(uiAttrRe)) {
    const attrValue = match[1] ?? match[2] ?? '';
    const hits = attrValue.match(/\{[a-zA-Z0-9_]+\}/g);
    if (hits) {
      leakedAttrTokens.push(...hits);
    }
  }
  expect(
    leakedAttrTokens,
    `Raw placeholder token leaked in UI HTML attributes of ${label}`
  ).toEqual([]);
}

describe('Tier 4: Runtime locale rendering across EN / TR / DE (SSR smoke)', () => {
  const originalDocument = (globalThis as unknown as { document?: unknown }).document;

  beforeAll(() => {
    const noop = () => {};
    const canvasStub = {
      width: 480,
      height: 200,
      getContext: () => ({
        clearRect: noop,
        fillRect: noop,
        strokeRect: noop,
        beginPath: noop,
        moveTo: noop,
        lineTo: noop,
        quadraticCurveTo: noop,
        arc: noop,
        closePath: noop,
        fill: noop,
        stroke: noop,
        fillText: noop,
        save: noop,
        restore: noop,
        translate: noop,
        rotate: noop,
        scale: noop,
        measureText: (txt: string) => ({ width: txt.length * 8 }),
        fillStyle: '#000000',
        strokeStyle: '#000000',
        lineWidth: 1,
        font: '16px sans-serif',
        textAlign: 'center',
        textBaseline: 'middle',
      }),
      toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    };
    (globalThis as unknown as { document?: unknown }).document = {
      createElement: (tag: string) => (tag === 'canvas' ? canvasStub : {}),
    };
  });

  afterAll(() => {
    if (originalDocument === undefined) {
      delete (globalThis as unknown as { document?: unknown }).document;
    } else {
      (globalThis as unknown as { document?: unknown }).document = originalDocument;
    }
  });

  it('Scenario 1: renders FeatureHubModal, DocumentTabBar, and OpenSourceNoticesModal cleanly with distinct EN/TR/DE copy and preserved SPDX pills', () => {
    const outputs: Record<AppLocale, string> = { en: '', tr: '', de: '' };

    for (const loc of LOCALES) {
      const hubHtml = renderInLocale(
        loc,
        <FeatureHubModal
          isOpen
          onClose={() => {}}
          onRunAction={() => {}}
          hasPdf
          isBusy={false}
          pageCount={4}
          scannedPagesCount={1}
          formFieldCount={2}
          savedSignaturesCount={1}
          vaultFontsCount={3}
        />
      );
      const tabHtml = renderInLocale(
        loc,
        <DocumentTabBar
          tabs={[
            {
              id: 'tab-1',
              fileName: 'contract.pdf',
              pageCount: 4,
              isDirty: true,
              verifiedSignatureCount: 1,
              hasTamperedSignature: false,
            } as never,
          ]}
          activeTabId="tab-1"
          splitViewOpen
          canSwapPanes
          onSelectTab={() => {}}
          onCloseTab={() => {}}
          onDuplicateTab={() => {}}
          onReorderTabs={() => {}}
          onOpenNewTabClick={() => {}}
          onCreateBlankTab={() => {}}
          onToggleSplitView={() => {}}
          onSwapSplitPanes={() => {}}
        />
      );
      const noticesHtml = renderInLocale(
        loc,
        <OpenSourceNoticesModal isOpen onClose={() => {}} />
      );

      for (const spdx of ['MIT', 'Apache-2.0', 'MPL-2.0 (Tauri)']) {
        expect(noticesHtml).toContain(spdx);
      }

      const combined = `${hubHtml}\n${tabHtml}\n${noticesHtml}`;
      assertNoRawPlaceholderLeaks(combined, `Scenario 1 (${loc})`);
      outputs[loc] = combined;
    }

    expect(outputs.en).toContain('All pullMyDesk Tools');
    expect(outputs.tr).toContain('Tüm pullMyDesk Araçları');
    expect(outputs.de).toContain('Alle pullMyDesk Werkzeuge');
    expect(outputs.en).not.toBe(outputs.tr);
    expect(outputs.en).not.toBe(outputs.de);
    expect(outputs.tr).not.toBe(outputs.de);
  });

  it('Scenario 2: renders WorkspaceErrorBoundary error state and StudioSuspenseFallback with distinct EN/TR/DE localization', () => {
    expect((WorkspaceErrorBoundary as { contextType?: unknown }).contextType).toBe(
      UiPreferencesContext
    );

    const outputs: Record<AppLocale, string> = { en: '', tr: '', de: '' };

    for (const loc of LOCALES) {
      const derived = WorkspaceErrorBoundary.getDerivedStateFromError(
        new Error('Simulated canvas error')
      );
      const boundary = new WorkspaceErrorBoundary({
        areaName: 'PDF Single Viewer',
        onResetHome: () => {},
        children: <div>ok</div>,
      });
      boundary.state = derived;
      (boundary as unknown as { context: UiPreferencesContextValue }).context = makeCtx(loc);
      const errorElement = boundary.render() as React.ReactElement;

      const errorHtml = renderInLocale(loc, errorElement);
      const suspenseHtml = renderInLocale(loc, <StudioSuspenseFallback />);
      const combined = `${errorHtml}\n${suspenseHtml}`;

      expect(combined).toContain('Simulated canvas error');
      assertNoRawPlaceholderLeaks(combined, `Scenario 2 (${loc})`);
      outputs[loc] = combined;
    }

    expect(outputs.en).not.toBe(outputs.tr);
    expect(outputs.en).not.toBe(outputs.de);
    expect(outputs.tr).not.toBe(outputs.de);
  });

  it('Scenario 3: renders DynamicStampModal with canvas 2D stub and distinct EN/TR/DE localization', () => {
    const outputs: Record<AppLocale, string> = { en: '', tr: '', de: '' };

    for (const loc of LOCALES) {
      const html = renderInLocale(
        loc,
        <DynamicStampModal
          isOpen
          activePageNumber={2}
          onClose={() => {}}
          onPlaceStampOnPage={() => {}}
          onSaveStampToVault={() => {}}
        />
      );
      expect(html).toContain('data:image/png;base64');
      assertNoRawPlaceholderLeaks(html, `Scenario 3 (${loc})`);
      outputs[loc] = html;
    }

    expect(outputs.en).not.toBe(outputs.tr);
    expect(outputs.en).not.toBe(outputs.de);
    expect(outputs.tr).not.toBe(outputs.de);
  });

  it('Scenario 4: renders RedactionRibbon, RedactionSurface, and QrStudioModal with distinct EN/TR/DE localization', () => {
    const outputs: Record<AppLocale, string> = { en: '', tr: '', de: '' };

    for (const loc of LOCALES) {
      const ribbonHtml = renderInLocale(
        loc,
        <RedactionRibbon
          zones={[
            {
              id: 'z1',
              pageIndex: 0,
              xPercent: 10,
              yPercent: 10,
              widthPercent: 20,
              heightPercent: 8,
              fillColor: '#000000',
              overlayLabel: 'REDACTED',
            },
          ]}
          fillColor="#000000"
          overlayLabel="REDACTED"
          onChangeFillColor={() => {}}
          onChangeOverlayLabel={() => {}}
          onSearchAndMark={() => {}}
          onClearZones={() => {}}
          onBurnRedactions={() => {}}
        />
      );
      const surfaceHtml = renderInLocale(
        loc,
        <RedactionSurface
          pageIndex={0}
          zones={[
            {
              id: 'z1',
              pageIndex: 0,
              xPercent: 10,
              yPercent: 10,
              widthPercent: 20,
              heightPercent: 8,
              fillColor: '#000000',
              overlayLabel: 'REDACTED',
            },
          ]}
          fillColor="#000000"
          overlayLabel="REDACTED"
          onAddZone={() => {}}
          onRemoveZone={() => {}}
        />
      );
      const qrHtml = renderInLocale(
        loc,
        <QrStudioModal
          isOpen
          fileName="invoice.pdf"
          sourceBytes={new Uint8Array([1, 2, 3])}
          pageCount={3}
          activePageIndex={0}
          selectedPages={[0]}
          onClose={() => {}}
          onApplyVectorQrPdf={async () => {}}
          onPlaceDraggableQrOnPage={() => {}}
          onToast={() => {}}
        />
      );

      expect(qrHtml).toContain('<svg');
      const combined = `${ribbonHtml}\n${surfaceHtml}\n${qrHtml}`;
      assertNoRawPlaceholderLeaks(combined, `Scenario 4 (${loc})`);
      outputs[loc] = combined;
    }

    expect(outputs.en).not.toBe(outputs.tr);
    expect(outputs.en).not.toBe(outputs.de);
    expect(outputs.tr).not.toBe(outputs.de);
  });

  it('Scenario 5: renders SignatureCreatorModal with distinct EN/TR/DE localization and zero placeholder leaks', () => {
    const outputs: Record<AppLocale, string> = { en: '', tr: '', de: '' };

    for (const loc of LOCALES) {
      const html = renderInLocale(
        loc,
        <SignatureCreatorModal
          isOpen
          onClose={() => {}}
          onSaveSignature={() => {}}
        />
      );
      assertNoRawPlaceholderLeaks(html, `Scenario 5 (${loc})`);
      outputs[loc] = html;
    }

    expect(outputs.en).not.toBe(outputs.tr);
    expect(outputs.en).not.toBe(outputs.de);
    expect(outputs.tr).not.toBe(outputs.de);
  });
});
