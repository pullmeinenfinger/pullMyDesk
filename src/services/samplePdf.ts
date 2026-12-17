import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

async function createSampleHighDpiFigurePng(): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 760;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#0f766e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < canvas.height; y += 4) {
    for (let x = 0; x < canvas.width; x += 4) {
      const wave =
        Math.sin(x * 0.023 + y * 0.017) * 28 +
        Math.cos(x * 0.041 - y * 0.031) * 22 +
        ((x * 13 + y * 7) % 19);
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0.01, Math.min(0.14, (wave + 50) / 700))})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const bars = [
    { label: 'Raw Scan (300 DPI)', pct: 0.92, color: '#f43f5e' },
    { label: 'Light Preset (Lossless)', pct: 0.74, color: '#38bdf8' },
    { label: 'Balanced Preset (150 DPI)', pct: 0.28, color: '#34d399' },
    { label: 'Extreme Preset (85 DPI)', pct: 0.14, color: '#fbbf24' },
  ];

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Segoe UI, sans-serif';
  ctx.fillText('Embedded 300-DPI Raster Figure (Compression Test Target)', 64, 92);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '26px Segoe UI, sans-serif';
  ctx.fillText(
    'Open "Compress" in the toolbar to inspect this image & preview side-by-side quality!',
    64,
    142
  );

  bars.forEach((b, idx) => {
    const top = 215 + idx * 122;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 26px Segoe UI, sans-serif';
    ctx.fillText(b.label, 64, top);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(64, top + 18, 1260, 44);

    ctx.fillStyle = b.color;
    ctx.fillRect(64, top + 18, Math.round(1260 * b.pct), 44);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function createSampleFlatScanInvoiceJpeg(): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1190;
  canvas.height = 1684;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8f6f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#d6d3c9';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.fillText('SCANNED HARDWARE INVOICE #INV-2026-84', 96, 155);

  ctx.fillStyle = '#475569';
  ctx.font = '28px Arial, sans-serif';
  ctx.fillText('FLAT IMAGE PAGE (ZERO EMBEDDED PDF TEXT — READY FOR LOCAL OCR)', 96, 208);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, 244);
  ctx.lineTo(canvas.width - 96, 244);
  ctx.stroke();

  const scanLines = [
    { y: 320, bold: true, text: 'Vendor: Northstar Optical Systems GmbH' },
    { y: 372, bold: false, text: 'Invoice Date: November 28, 2026' },
    { y: 424, bold: false, text: 'Customer Reference: PO-99412-LOCAL' },
    { y: 520, bold: true, text: 'Line Items & Delivered Equipment:' },
    { y: 585, bold: false, text: '1. High-Speed Document Scanner Unit .......... $1,240.00' },
    { y: 645, bold: false, text: '2. On-Device Offline OCR License ............. $0.00 (Included)' },
    { y: 705, bold: false, text: '3. Local Encrypted Vault Module .............. $360.00' },
    { y: 810, bold: true, text: 'Total Amount Due: $1,600.00 USD' },
    { y: 925, bold: false, text: 'Tip: Click "Recognize Text (OCR)" in the top banner to turn this' },
    { y: 975, bold: false, text: 'flat scan into selectable Searchable PDF text or Editable Vector text!' },
  ];

  for (const item of scanLines) {
    ctx.fillStyle = item.bold ? '#0f172a' : '#1e293b';
    ctx.font = `${item.bold ? 'bold ' : ''}31px Arial, sans-serif`;
    ctx.fillText(item.text, 96, item.y);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Generates a 5-page local demo PDF covering Phases 1–7 out of the box:
 * - Page Overview thumbnail grid (duplicate, delete, drag-reorder, rotate)
 * - Direct Text & Element Editing (Page 1–4)
 * - Smart Compression Studio (Page 2 high-DPI figure)
 * - Forensic PII Redaction targets (Page 3 email/phone/currency)
 * - Interactive AcroForm fields + Signing Box (Page 4)
 * - Scanned Page Auto-Detection & Local WASM OCR (Page 5 flat scan)
 */
export async function generateDemoPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  doc.setTitle('Service & Consulting Agreement — pullMyDesk');
  doc.setAuthor('pullMyDesk Demo Generator');
  doc.setSubject('Complete Local-First PDF Suite (Phases 1-7)');
  doc.setKeywords(['PDF', 'Compression', 'OCR', 'Forms', 'Redaction', 'Signatures']);

  const [highDpiFigureBytes, flatScanInvoiceBytes] = await Promise.all([
    createSampleHighDpiFigurePng(),
    createSampleFlatScanInvoiceJpeg(),
  ]);

  const embeddedFigure = highDpiFigureBytes ? await doc.embedPng(highDpiFigureBytes) : null;
  const embeddedScanPage = flatScanInvoiceBytes ? await doc.embedJpg(flatScanInvoiceBytes) : null;
  const form = doc.getForm();

  const pagesSpec = [
    {
      badge: 'PAGE 1 OF 5  •  STUDIO OVERVIEW (PHASES 1-7)',
      title: 'Service & Consulting Agreement',
      subtitle: '100% Local PDF Editor — Overview, Edit, Forms, Redact, OCR, Sign & Compress',
      accent: rgb(0.15, 0.39, 0.92),
      body: [
        'Welcome to pullMyDesk! Every tool runs 100% locally on Windows, Web, and Android.',
        '',
        'Try all 7 roadmap capabilities right now:',
        '  1. Overview: Duplicate, delete, rotate, or drag-reorder page thumbnails.',
        '  2. Edit: Double-click text to edit in place, or move/resize/replace images & shapes.',
        '  3. Forms & Sign: Open Page 4 in "Forms" mode to fill interactive AcroForms & stamp signatures.',
        '  4. Redact, OCR & Batch: Scrub PII on Page 3, OCR Page 5, or run Batch ZIP jobs!',
      ],
    },
    {
      badge: 'PAGE 2 OF 5  •  SCOPE & EMBEDDED HIGH-DPI FIGURE',
      title: 'Section 1 — Architecture & Compression Benchmark',
      subtitle: 'Contains an embedded 1400x760 raster PNG to test Smart Image Downsampling',
      accent: rgb(0.05, 0.58, 0.53),
      body: [
        '1.1 Vector Text Preservation: Compressing this PDF downsamples raster images while keeping text sharp.',
        '1.2 Pre-Compression Analyzer: Breaks down % Images, % Fonts, % Content Streams, and Metadata.',
        '1.3 Side-by-Side Quality Preview: Zoom & pan Original vs. Compressed before applying changes.',
      ],
    },
    {
      badge: 'PAGE 3 OF 5  •  BILLING & PII REDACTION TEST TARGETS',
      title: 'Section 2 — Confidential Billing & Contact Details',
      subtitle: 'Switch to "Redact" mode and click Emails, Phones, or $ Amounts to test True Redaction!',
      accent: rgb(0.49, 0.23, 0.93),
      body: [
        'Primary Billing Contact:   billing@northstar-optics.example',
        'Emergency Escalation Tel:  +49 (30) 555-0194',
        'Retainer Contract Value:   $4,850.00 USD',
        '',
        'Forensic Redaction Note: Burning redactions destroys both pixels and underlying PDF text tokens',
        'for marked regions while keeping surrounding unredacted words selectable and searchable.',
      ],
    },
    {
      badge: 'PAGE 4 OF 5  •  INTERACTIVE ACROFORMS & EXECUTION',
      title: 'Section 3 — Fillable Form Fields & Signatures',
      subtitle: 'Switch to "Forms" mode to fill these AcroForm fields, or place a saved signature below',
      accent: rgb(0.86, 0.25, 0.35),
      body: [
        'Authorized Representative:',
        '',
        'Execution Date:',
        '',
        'Approval Status:',
        '',
        'Accept Local-First Terms:',
      ],
    },
  ];

  for (let i = 0; i < pagesSpec.length; i++) {
    const spec = pagesSpec[i];
    const page = doc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();

    page.drawRectangle({
      x: 0,
      y: height - 110,
      width,
      height: 110,
      color: spec.accent,
    });

    page.drawText(spec.badge, {
      x: 48,
      y: height - 45,
      size: 10,
      font: fontBold,
      color: rgb(0.9, 0.94, 1),
    });

    page.drawText(spec.title, {
      x: 48,
      y: height - 76,
      size: 20,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText(spec.subtitle, {
      x: 48,
      y: height - 145,
      size: 11,
      font: fontBold,
      color: rgb(0.25, 0.3, 0.4),
    });

    page.drawLine({
      start: { x: 48, y: height - 160 },
      end: { x: width - 48, y: height - 160 },
      thickness: 1,
      color: rgb(0.85, 0.88, 0.92),
    });

    let cursorY = height - 198;
    for (const line of spec.body) {
      if (line === '') {
        cursorY -= 16;
        continue;
      }
      page.drawText(line, {
        x: 48,
        y: cursorY,
        size: 11,
        font: fontRegular,
        color: rgb(0.15, 0.18, 0.24),
      });
      cursorY -= 24;
    }

    if (i === 1 && embeddedFigure) {
      page.drawImage(embeddedFigure, {
        x: 48,
        y: 265,
        width: width - 96,
        height: 270,
      });
    }

    // Add real interactive AcroForm fields + Signature Box on Page 4
    if (i === 3) {
      const repField = form.createTextField('representative_name');
      repField.setText('Alex Morgan');
      repField.addToPage(page, {
        x: 215,
        y: height - 204,
        width: 240,
        height: 22,
        font: fontRegular,
        borderWidth: 1,
        borderColor: rgb(0.55, 0.65, 0.82),
        backgroundColor: rgb(0.97, 0.98, 1),
      });

      const dateField = form.createTextField('execution_date');
      dateField.setText('2026-11-28');
      dateField.addToPage(page, {
        x: 215,
        y: height - 244,
        width: 150,
        height: 22,
        font: fontRegular,
        borderWidth: 1,
        borderColor: rgb(0.55, 0.65, 0.82),
        backgroundColor: rgb(0.97, 0.98, 1),
      });

      const statusDropdown = form.createDropdown('approval_status');
      statusDropdown.setOptions(['Approved for Execution', 'Pending Legal Review', 'Draft']);
      statusDropdown.select('Approved for Execution');
      statusDropdown.addToPage(page, {
        x: 215,
        y: height - 284,
        width: 200,
        height: 22,
        font: fontRegular,
        borderWidth: 1,
        borderColor: rgb(0.55, 0.65, 0.82),
        backgroundColor: rgb(0.97, 0.98, 1),
      });

      const termsCheck = form.createCheckBox('accept_terms');
      termsCheck.addToPage(page, {
        x: 215,
        y: height - 322,
        width: 18,
        height: 18,
        borderWidth: 1,
        borderColor: rgb(0.55, 0.65, 0.82),
        backgroundColor: rgb(0.97, 0.98, 1),
      });
      termsCheck.check();

      page.drawRectangle({
        x: 48,
        y: 230,
        width: 260,
        height: 110,
        borderColor: spec.accent,
        borderWidth: 1.5,
        color: rgb(0.98, 0.98, 1),
      });
      page.drawText('SIGN HERE (Click a saved signature in the right panel)', {
        x: 60,
        y: 322,
        size: 8.5,
        font: fontBold,
        color: spec.accent,
      });
    }

    page.drawText(`pullMyDesk Demo  •  Original Page ${i + 1}`, {
      x: 48,
      y: 36,
      size: 9,
      font: fontRegular,
      color: rgb(0.55, 0.58, 0.65),
    });
  }

  if (embeddedScanPage) {
    const scanPage = doc.addPage([595.28, 841.89]);
    scanPage.drawImage(embeddedScanPage, {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });
  }

  form.updateFieldAppearances(fontRegular);
  return doc.save({ useObjectStreams: false });
}
