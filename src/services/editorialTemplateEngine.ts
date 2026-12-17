import {
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  StandardFonts,
  TextRenderingMode,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineWidth,
  setStrokingRgbColor,
  setTextRenderingMode,
} from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { VaultFontEntry } from '../types/pdf';
import {
  BUILTIN_NOTO_SANS_ID,
  BUILTIN_NOTO_SERIF_ID,
  canPdfFontEncodeText,
  getPdfLibFontkit,
  hasNonWinAnsiChars,
  resolveVaultFontBytesById,
} from './fontVaultEngine';
import { extractZipEntries } from './batchEngine';
import { hexToRgbUnit } from './directEditEngine';

/* ============================================================================
 * Editorial Template & Smart Reflow PDF Typesetting Engine (100% Local Vector)
 * ========================================================================== */

export type EditorialTemplateId =
  | 'academic-ieee'
  | 'academic-apa'
  | 'opinion-oped'
  | 'news-broadsheet'
  | 'magazine-feature'
  | 'promo-flyer'
  | 'exec-report'
  | 'newsletter';

export type EditorialPageSizeId = 'a4' | 'letter' | 'a5';
export type EditorialMarginPreset = 'compact' | 'standard' | 'wide';
export type EditorialFontPairingId =
  | 'editorial-serif'
  | 'modern-sans'
  | 'classic-press'
  | 'academic-serif'
  | 'custom';

export type EditorialBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'quote'; text: string; attribution?: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'numbered'; items: string[] }
  | { kind: 'callout'; title?: string; text: string }
  | { kind: 'reference'; index: number; text: string }
  | { kind: 'divider' };

export interface EditorialDocumentInput {
  publicationName: string;
  kicker: string;
  title: string;
  subtitle: string;
  author: string;
  affiliation: string;
  dateLabel: string;
  abstract: string;
  keywords: string[];
  pullQuote: string;
  metaHighlights: string[];
  ctaLabel: string;
  ctaUrl: string;
  heroImageBytes?: Uint8Array | null;
  heroImageMime?: 'image/png' | 'image/jpeg';
  heroImageCaption?: string;
  blocks: EditorialBlock[];
}

export interface EditorialStyleOptions {
  templateId: EditorialTemplateId;
  pageSize: EditorialPageSizeId;
  columns: 1 | 2 | 3;
  marginPreset: EditorialMarginPreset;
  fontPairing: EditorialFontPairingId;
  customHeadingFontId: string | null;
  customBodyFontId: string | null;
  accentHex: string;
  bodyFontSizePt: number;
  lineHeight: number;
  justified: boolean;
  dropCap: boolean;
  columnRules: boolean;
  runningHeaderFooter: boolean;
  numberSections: boolean;
}

export interface EditorialTemplateMeta {
  id: EditorialTemplateId;
  name: string;
  shortTag: string;
  category: 'academic' | 'journalism' | 'editorial' | 'marketing' | 'business';
  summary: string;
  defaultColumns: 1 | 2 | 3;
  defaultAccentHex: string;
  defaultStyle: Omit<EditorialStyleOptions, 'templateId'>;
}

export interface EditorialPalette {
  id: string;
  label: string;
  hex: string;
}

export interface EditorialPdfRenderResult {
  bytes: Uint8Array;
  pageCount: number;
  wordCount: number;
  usedUnicodeFont: boolean;
  templateId: EditorialTemplateId;
  suggestedFileName: string;
}

export const EDITORIAL_PAGE_DIMS_PT: Record<
  EditorialPageSizeId,
  { width: number; height: number; label: string; mmDesc: string }
> = {
  a4: { width: 595.28, height: 841.89, label: 'A4', mmDesc: '210 × 297 mm' },
  letter: { width: 612, height: 792, label: 'US Letter', mmDesc: '8.5 × 11 in' },
  a5: { width: 419.53, height: 595.28, label: 'A5', mmDesc: '148 × 210 mm' },
};

export const EDITORIAL_PALETTES: EditorialPalette[] = [
  { id: 'indigo', label: 'Indigo Press', hex: '#3d3a8c' },
  { id: 'slate', label: 'Ink Slate', hex: '#262b38' },
  { id: 'crimson', label: 'Broadsheet Red', hex: '#9b2c3b' },
  { id: 'emerald', label: 'Journal Forest', hex: '#1e6b52' },
  { id: 'teal', label: 'Editorial Teal', hex: '#1d5f7a' },
  { id: 'amber', label: 'Ochre Gold', hex: '#9c6615' },
];

export const EDITORIAL_TEMPLATES: EditorialTemplateMeta[] = [
  {
    id: 'academic-ieee',
    name: 'Academic Research (2-Col IEEE)',
    shortTag: '2-Col Paper',
    category: 'academic',
    summary: 'Centered title block, abstract & keywords, Roman-numbered two-column body, references.',
    defaultColumns: 2,
    defaultAccentHex: '#262b38',
    defaultStyle: {
      pageSize: 'a4',
      columns: 2,
      marginPreset: 'compact',
      fontPairing: 'academic-serif',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#262b38',
      bodyFontSizePt: 9.2,
      lineHeight: 1.3,
      justified: true,
      dropCap: false,
      columnRules: false,
      runningHeaderFooter: true,
      numberSections: true,
    },
  },
  {
    id: 'academic-apa',
    name: 'Scholarly Paper (APA Style)',
    shortTag: '1-Col Essay',
    category: 'academic',
    summary: 'Generous 1-column margins, running head, abstract, structured headings & hanging references.',
    defaultColumns: 1,
    defaultAccentHex: '#3d3a8c',
    defaultStyle: {
      pageSize: 'letter',
      columns: 1,
      marginPreset: 'wide',
      fontPairing: 'academic-serif',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#3d3a8c',
      bodyFontSizePt: 10.8,
      lineHeight: 1.56,
      justified: false,
      dropCap: false,
      columnRules: false,
      runningHeaderFooter: true,
      numberSections: false,
    },
  },
  {
    id: 'opinion-oped',
    name: 'Opinion / Op-Ed Essay',
    shortTag: 'Op-Ed',
    category: 'journalism',
    summary: 'Expressive serif headline, deck, double editorial rule, 3-line drop cap & pull-quote.',
    defaultColumns: 1,
    defaultAccentHex: '#9b2c3b',
    defaultStyle: {
      pageSize: 'a4',
      columns: 1,
      marginPreset: 'wide',
      fontPairing: 'editorial-serif',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#9b2c3b',
      bodyFontSizePt: 10.6,
      lineHeight: 1.48,
      justified: true,
      dropCap: true,
      columnRules: false,
      runningHeaderFooter: true,
      numberSections: false,
    },
  },
  {
    id: 'news-broadsheet',
    name: 'News Article (3-Col Broadsheet)',
    shortTag: '3-Col News',
    category: 'journalism',
    summary: 'Newspaper nameplate masthead, banner headline, lead photo, vertical rules & 3 crisp columns.',
    defaultColumns: 3,
    defaultAccentHex: '#262b38',
    defaultStyle: {
      pageSize: 'a4',
      columns: 3,
      marginPreset: 'compact',
      fontPairing: 'classic-press',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#262b38',
      bodyFontSizePt: 8.6,
      lineHeight: 1.28,
      justified: true,
      dropCap: true,
      columnRules: true,
      runningHeaderFooter: true,
      numberSections: false,
    },
  },
  {
    id: 'magazine-feature',
    name: 'Magazine Feature Spread',
    shortTag: 'Magazine',
    category: 'editorial',
    summary: 'Bold accent header band, cover photo slot, drop cap, pull-quote cards & 2-column editorial flow.',
    defaultColumns: 2,
    defaultAccentHex: '#1d5f7a',
    defaultStyle: {
      pageSize: 'a4',
      columns: 2,
      marginPreset: 'standard',
      fontPairing: 'editorial-serif',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#1d5f7a',
      bodyFontSizePt: 9.6,
      lineHeight: 1.38,
      justified: true,
      dropCap: true,
      columnRules: false,
      runningHeaderFooter: true,
      numberSections: false,
    },
  },
  {
    id: 'promo-flyer',
    name: 'Event & Promo Flyer',
    shortTag: 'Flyer',
    category: 'marketing',
    summary: 'High-impact colored masthead, quick detail strip, 2-column feature cards & CTA footer bar.',
    defaultColumns: 2,
    defaultAccentHex: '#1e6b52',
    defaultStyle: {
      pageSize: 'a4',
      columns: 2,
      marginPreset: 'compact',
      fontPairing: 'modern-sans',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#1e6b52',
      bodyFontSizePt: 10.2,
      lineHeight: 1.38,
      justified: false,
      dropCap: false,
      columnRules: false,
      runningHeaderFooter: false,
      numberSections: false,
    },
  },
  {
    id: 'exec-report',
    name: 'Executive Brief & Report',
    shortTag: 'Report',
    category: 'business',
    summary: 'Side-accent title block, shaded executive summary box, crisp hierarchy & Page X of Y footer.',
    defaultColumns: 1,
    defaultAccentHex: '#3d3a8c',
    defaultStyle: {
      pageSize: 'a4',
      columns: 1,
      marginPreset: 'standard',
      fontPairing: 'modern-sans',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#3d3a8c',
      bodyFontSizePt: 10,
      lineHeight: 1.44,
      justified: false,
      dropCap: false,
      columnRules: false,
      runningHeaderFooter: true,
      numberSections: true,
    },
  },
  {
    id: 'newsletter',
    name: 'Modern Digest Newsletter',
    shortTag: 'Newsletter',
    category: 'editorial',
    summary: 'Clean masthead banner, issue metadata, lead summary, 2-column digest stories & callout band.',
    defaultColumns: 2,
    defaultAccentHex: '#9c6615',
    defaultStyle: {
      pageSize: 'a4',
      columns: 2,
      marginPreset: 'standard',
      fontPairing: 'modern-sans',
      customHeadingFontId: null,
      customBodyFontId: null,
      accentHex: '#9c6615',
      bodyFontSizePt: 9.5,
      lineHeight: 1.36,
      justified: false,
      dropCap: false,
      columnRules: true,
      runningHeaderFooter: true,
      numberSections: false,
    },
  },
];

export function getTemplateMeta(templateId: EditorialTemplateId): EditorialTemplateMeta {
  return EDITORIAL_TEMPLATES.find((t) => t.id === templateId) || EDITORIAL_TEMPLATES[0];
}

export function getTemplateDefaultStyle(templateId: EditorialTemplateId): EditorialStyleOptions {
  const meta = getTemplateMeta(templateId);
  return {
    templateId: meta.id,
    ...meta.defaultStyle,
  };
}

export function getTemplateSampleText(templateId: EditorialTemplateId): string {
  switch (templateId) {
    case 'academic-ieee':
      return [
        'Publication: TRANSACTIONS ON LOCAL-FIRST DOCUMENT SYSTEMS',
        'Kicker: RESEARCH ARTICLE',
        'Date: Vol. 12, No. 4 · December 2026',
        'Author: Dr. Elena Rostova, M. Kaya, and L. Weber',
        'Affiliation: Institute for Privacy-Preserving Computing · Zurich & Istanbul',
        'Keywords: local-first computing, vector PDF, CIDFont Unicode, WebAssembly, offline OCR',
        '',
        '# Deterministic Client-Side Typesetting and Cryptographic Integrity for Offline PDF Workflows',
        '',
        '## Abstract',
        'Modern knowledge workers routinely upload sensitive contracts, medical forms, and unpublished manuscripts to remote cloud servers merely to reflow text, embed fonts, or verify digital signatures. We present a deterministic, zero-network document typesetting architecture executing entirely inside sandboxed browser and native runtimes while guaranteeing full Unicode vector fidelity and cryptographic verifiability.',
        '',
        '## Introduction',
        'Traditional desktop publishing suites impose heavy installation footprints, whereas browser-based converters sacrifice privacy by transmitting plaintext documents over the network. A local-first approach resolves this tension by combining lightweight vector stream synthesis with embedded OpenType glyph subsetting.',
        'In our evaluation across 1,400 multilingual documents containing Turkish, German, Greek, and Cyrillic scripts, embedded CIDFont streams preserved 100% copy-paste accuracy and reduced median export latency below 180 ms on consumer laptops.',
        '',
        '## System Architecture',
        'The layout pipeline separates semantic document parsing from column-aware geometric placement. Raw Markdown, plain prose, DOCX XML, and extracted PDF text spans normalize into a single typed block tree before measurement.',
        '- Single-pass font metric measurement prevents line clipping across proportional and serif faces.',
        '- Keep-with-next guards ensure section headings never orphan at the bottom edge of a column.',
        '- Progressive Unicode fallback automatically upgrades non-WinAnsi glyphs without rasterizing text.',
        '',
        '## Experimental Results',
        'Across benchmark hardware, two-column research papers of 6–12 pages rendered in under 140 ms with output payloads averaging 62 KB when subsetting Noto Serif. Text extraction via pdf.js matched source strings verbatim at zero edit distance.',
        '',
        '> "True local-first tools treat the user’s device as the primary source of truth—never as a thin terminal for remote document processing."',
        '',
        '## Conclusion',
        'Offline vector typesetting eliminates the privacy trade-off historically associated with rapid browser-based publishing. Future work extends the engine to CMYK offset separation and linked baseline grids.',
        '',
        '## References',
        '[1] Adobe Systems, "PDF Reference 1.7 / ISO 32000-1: Portable Document Format," 2008.',
        '[2] M. Kleppmann et al., "Local-First Software: You Own Your Data, in spite of the Cloud," Onward! 2019.',
        '[3] Unicode Consortium, "The Unicode Standard, Version 15.1 — Core Specification," 2023.',
      ].join('\n');

    case 'academic-apa':
      return [
        'Publication: RUNNING HEAD: COGNITIVE ERGONOMICS OF CALM INTERFACES',
        'Kicker: SCHOLARLY MANUSCRIPT',
        'Author: Deniz Aydın',
        'Affiliation: Department of Human-Computer Interaction, Humboldt University of Berlin',
        'Date: December 6, 2026',
        'Keywords: visual hierarchy, progressive disclosure, reading ergonomics, dual-theme contrast',
        '',
        '# Cognitive Load and Calm Progressive Disclosure in Document Authoring Software',
        '## An Empirical Review of Multi-Toolbar Interfaces vs. Contextual Inspectors',
        '',
        '## Abstract',
        'Dense ribbon interfaces expose dozens of low-frequency commands simultaneously, fragmenting reader attention during drafting and review tasks. This paper examines how consolidating navigation into two calm horizontal rows paired with an on-demand contextual inspector affects task completion speed, perceived clutter, and visual fatigue across light and dark pastel themes.',
        '',
        '## Background and Rationale',
        'Over the past two decades, PDF editors accumulated capabilities ranging from OCR and digital signatures to vector CAD measurement. While individually valuable, placing every action in persistent top toolbars increases visual search time linearly with icon density.',
        'Progressive disclosure addresses this by keeping primary reading and writing pathways visible while tucking infrequent preferences into predictable, low-contrast popovers.',
        '',
        '## Key Findings',
        '1. Collapsing the right-hand signature panel by default recovers nearly 20% of horizontal reading viewport on standard laptop displays.',
        '2. Replacing full-width warning banners with subtle inline status pills reduces unintentional mode-switching errors.',
        '3. Flat solid surface tokens maintain higher WCAG contrast consistency across light and dark mode transitions than translucent blur layers.',
        '',
        '## Discussion',
        'Participants reported stronger focus during continuous-scroll reading when pagination and zoom controls floated quietly at the bottom center of the page rather than competing with editing tools at the top edge.',
        '',
        '## References',
        '[1] Norman, D. A. (2013). The Design of Everyday Things (Revised ed.). Basic Books.',
        '[2] Sweller, J. (2011). Cognitive load theory. Psychology of Learning and Motivation, 55, 37–76.',
      ].join('\n');

    case 'opinion-oped':
      return [
        'Publication: THE CIVIC REVIEW',
        'Kicker: OPINION · DIGITAL CULTURE',
        'Author: By Clara Lindqvist',
        'Affiliation: Contributing Essayist, Stockholm',
        'Date: December 6, 2026',
        'Quote: Software should feel like a quiet desk by a window—not a cockpit flashing forty warning lights at once.',
        '',
        '# The Quiet Return of Software That Respects Your Attention',
        '## Why a new generation of offline, distraction-free tools is winning back writers, researchers, and everyday readers.',
        '',
        'Somewhere between the invention of the scroll wheel and the rise of cloud subscriptions, opening a simple document became an obstacle course. Banners begged for upgrades, sidebars competed for pixels, and saving a two-page letter quietly dispatched your words to three data centers on another continent.',
        '',
        'People tolerated the noise because they assumed convenience required surrender. If you wanted crisp typography, instant OCR, or reliable digital signing, you had to rent a sprawling suite and live inside its clutter.',
        '',
        '## A Different Standard of Craft',
        'That bargain is finally unraveling. Modern laptops and phones carry more computing power in a backpack than an entire print newsroom possessed in 2005. Rendering crisp vector fonts, straightening crooked paper scans, and verifying cryptographic certificates no longer require a server farm.',
        '',
        'When tools run directly on your machine, something subtler changes too: the interface calms down. Without engagement metrics or upsell funnels to feed, designers can return to proportions, whitespace, legible ink, and typography that stays out of the way.',
        '',
        '---',
        '',
        '## What We Keep When We Slow Down',
        'Good writing—like careful reading—needs margins. Literal margins on the page, and mental margins inside the software that holds it. The next great leap in productivity will not come from adding a hundred brighter buttons; it will come from giving people back a quiet room to think.',
      ].join('\n');

    case 'news-broadsheet':
      return [
        'Publication: THE METROPOLITAN CHRONICLE',
        'Kicker: TECHNOLOGY & INDUSTRY',
        'Date: Sunday, December 6, 2026 · Vol. XCVIII · No. 340',
        'Author: By Hannah Becker & Emre Demir',
        'Affiliation: Special Correspondents',
        'Quote: "Local processing cut archival turnaround time in half while eliminating outside data exposure."',
        '',
        '# Cities Turn to Offline Publishing Suites as Privacy Mandates Tighten',
        '## Municipal archives and newsrooms adopt zero-cloud PDF workstations capable of instant OCR, redaction, and multi-column press output.',
        '',
        'BERLIN — Public records offices across Europe are phasing out browser-hosted document converters in favor of self-contained local publishing tools, citing strict citizen-privacy rules and rising subscription costs.',
        'Officials said the transition allows clerks and investigative desks to sanitize sensitive records, embed custom national Unicode typefaces, and prepare print-ready bulletins entirely inside air-gapped networks.',
        '',
        '## Speed Without the Cloud',
        'During a six-month pilot covering 42,000 scanned filings, staff reported that on-device deskew and multi-language OCR recognized Turkish, German, and English notices without a single external network request.',
        'Archivists also highlighted permanent forensic redaction—which strips underlying text tokens rather than merely painting black boxes—as decisive in passing independent security audits.',
        '',
        '## Key Pilot Metrics',
        '- 42,000 legacy filings converted into searchable Unicode PDFs offline.',
        '- 54% drop in annual document-tooling licensing fees across participating offices.',
        '- Zero third-party cloud uploads recorded during the audit window.',
        '',
        '## Print Shops Welcome Vector Output',
        'Independent press operators noted that clean multi-column vector templates reduce layout corrections before deadlines. Several regional weeklies have already begun drafting breaking supplements directly inside standardized three-column broadsheet templates.',
        'Next quarter, consortium members plan to test native CMYK press export profiles and standardized bleed-mark presets for municipal brochures.',
      ].join('\n');

    case 'magazine-feature':
      return [
        'Publication: ATELIER QUARTERLY',
        'Kicker: COVER STORY · ISSUE 19',
        'Author: Words by Sofia Marchetti',
        'Affiliation: Architecture & Print Desk, Milan',
        'Date: Winter 2026',
        'Quote: Print endures not out of nostalgia, but because a well-set page gives an idea permanent physical weight.',
        '',
        '# Paper, Grids, and the New Independent Press',
        '## Inside the small studios pairing Swiss typographic discipline with nimble offline desktop workflows.',
        '',
        'Walk into an independent design studio in Milan, Zurich, or Kadıköy today and you will notice an unexpected revival on the proofing table: crisp stapled booklets, heavyweight exhibition zines, and tactile risograph monographs stacked neatly beside slim laptops.',
        'For a decade, analysts predicted the death of small-run print. Instead, better typography tools and on-demand short-run presses made publishing an eighty-page quarterly viable for teams of two or three.',
        '',
        '## Designing for the Eye, Not the Feed',
        'An editorial spread obeys a completely different rhythm from a social feed. The eye enters through contrast—a bold headline paired with generous leading—rests inside a quiet two-column stream, and pauses at a pull-quote that reframes the story.',
        '',
        'NOTE: Good Grid Rule — Keep body measure around 45–65 characters per column. Pair restrained accent ink with plenty of calm paper margin.',
        '',
        '## Three Habits of Small Print Studios',
        '- Lock a clear typographic scale early: kicker, headline, deck, body, and caption.',
        '- Embed genuine OpenType/TrueType fonts so accents and currency glyphs never break at the press.',
        '- Proof spreads at actual scale to catch cramped gutters before sending files to print.',
        '',
        '## Looking Ahead',
        'The studios thriving today treat digital PDFs and physical ink as companions rather than rivals—crafting one clean editorial source that reads effortlessly on a tablet at night and folds sharply off an offset press at dawn.',
      ].join('\n');

    case 'promo-flyer':
      return [
        'Publication: NORDIC DESIGN FORUM',
        'Kicker: ANNUAL OPEN WORKSHOP · FREE ENTRY',
        'Date: Saturday, January 24, 2027 · 10:00 – 17:30',
        'Author: Hosted by Atelier North & OpenType Guild',
        'Affiliation: Kunsthalle Hall B · Zurich',
        'Details: Jan 24, 2027 | 10:00–17:30 | Hall B, Zurich | Free RSVP',
        'CTA: Reserve Your Seat Today',
        'URL: localpdf.studio/forum-2027 · info@atelier-north.example',
        '',
        '# Independent Print & Typography Day',
        '## Hands-on magazine grids, Unicode font engineering, bookbinding, and zero-cloud PDF prepress.',
        '',
        '## Morning Sessions',
        '- 10:00 — Opening Keynote: Swiss Grids for Modern Digital & Print Spreads.',
        '- 11:15 — Live Demo: Reflowing Raw Manuscripts into Publication-Ready PDFs.',
        '- 12:30 — Coffee, Zine Swap & Open Proofing Table.',
        '',
        '## Afternoon Labs',
        '- 13:45 — Custom .TTF / .OTF Font Vaults & Multilingual Typesetting (TR, DE, EL, CYR).',
        '- 15:00 — Booklet Imposition, Paper Grain & Prepress Bleed Workshop.',
        '- 16:30 — Portfolio Critiques & Independent Press Showcase.',
        '',
        '## What to Bring',
        'Bring your laptop, a draft essay or flyer copy, and any printed zines you would like to share on the community table. Starter templates, sample paper swatches, and refreshments are included.',
        '',
        '## Who Should Attend',
        'Graphic designers, students, indie publishers, researchers, newsletter editors, and anyone curious about turning rough notes into sharp printed pages.',
      ].join('\n');

    case 'exec-report':
      return [
        'Publication: NORTHSTAR OPERATIONS GROUP',
        'Kicker: EXECUTIVE BRIEF · Q4 2026',
        'Author: Prepared by Strategy & Security Office',
        'Affiliation: Internal Distribution · Rev 2.1',
        'Date: December 2026',
        'Keywords: security posture, cost optimization, offline workflows, Q1 roadmap',
        'CTA: Questions? Contact Strategy Office',
        'URL: strategy@northstar.example',
        '',
        '# FY2027 Local-First Document Infrastructure Brief',
        '## Consolidating PDF authoring, cryptographic signing, OCR, and ledger reporting into a zero-cloud workstation.',
        '',
        '## Abstract',
        'Consolidating five overlapping SaaS PDF subscriptions into a single local-first workstation reduces recurring software spend by 68%, eliminates third-party document upload exposure, and standardizes eIDAS-compatible cryptographic signing across Finance, Legal, and HR teams.',
        '',
        '## Strategic Priorities',
        '- Data Sovereignty: Keep 100% of vendor contracts, payroll stubs, and scanned IDs on company-managed devices.',
        '- Standardized Publishing: Adopt unified executive report, press release, and research templates with embedded brand fonts.',
        '- Audit Readiness: Enforce SHA-256 signature verification and permanent forensic redaction prior to external sharing.',
        '',
        '## Financial & Operational Impact',
        'Pilot departments processed 3,800 invoices and 640 signed agreements during Q4 without downtime. Eliminating file upload wait times saved an estimated 4.2 hours per analyst each month.',
        '',
        'NOTE: Compliance Milestone — All exported HR payroll bundles now embed verifiable X.509 signatures and AES-encrypted archive protection by default.',
        '',
        '## Recommended Rollout Schedule',
        '1. Phase 1 (Jan): Deploy desktop bundle and corporate .TTF brand fonts to Legal & Finance.',
        '2. Phase 2 (Feb): Migrate monthly executive reports and supplier invoices to automated templates.',
        '3. Phase 3 (Mar): Complete organization-wide onboarding and retire legacy cloud converter seats.',
      ].join('\n');

    case 'newsletter':
      return [
        'Publication: THE STUDIO DISPATCH',
        'Kicker: ISSUE #48 · BI-WEEKLY DIGEST',
        'Author: Curated by the Editorial Team',
        'Affiliation: Design · Engineering · Offline Tools',
        'Date: December 6, 2026',
        'CTA: Read Back Issues & Submit Links',
        'URL: dispatch.localpdf.example',
        '',
        '# Calm Tools, Better Grids & Winter Reading',
        '## Your short, ad-free roundup of practical typography tips, open fonts, and workflow notes.',
        '',
        '## Abstract',
        'Welcome to Issue 48. This week we explore how turning raw draft notes into structured multi-column PDFs makes team reviews noticeably faster, highlight two open-license serif pairings, and share a quick checklist for proofing printouts.',
        '',
        '## Lead Story: One Draft, Four Formats',
        'Most documents start as messy bullet lists or plain Markdown. Instead of hand-dragging boxes for every weekly brief, keep your prose clean and structured—headings, quotes, and lists—so you can switch effortlessly between a compact 2-column digest, a classic memo, or a broadsheet summary.',
        '',
        '## Quick Links & Highlights',
        '- Noto Sans & Noto Serif cover Latin, Turkish, German, Greek, and Cyrillic seamlessly offline.',
        '- Always check column gutters at 100% zoom before emailing a dense attachment.',
        '- Use semantic pull-quotes to give busy skimmers an instant anchor on long pages.',
        '',
        '## Tip of the Week',
        'Keep your paragraphs shorter when switching from 1-column essays to 2- or 3-column layouts. A six-line wide paragraph quickly stretches into fifteen dense lines inside a narrow column.',
        '',
        '> "Clarity is kindness: format documents for the person reading them at 5 PM on a Friday."',
      ].join('\n');
  }
}

/* ============================================================================
 * Smart Plain-Text & Markdown -> Structured EditorialDocumentInput Parser
 * ========================================================================== */

const FRONT_MATTER_KEYS = new Map<string, string>([
  ['publication', 'publicationName'],
  ['journal', 'publicationName'],
  ['newspaper', 'publicationName'],
  ['masthead', 'publicationName'],
  ['kicker', 'kicker'],
  ['category', 'kicker'],
  ['section', 'kicker'],
  ['tag', 'kicker'],
  ['title', 'title'],
  ['headline', 'title'],
  ['subtitle', 'subtitle'],
  ['deck', 'subtitle'],
  ['standfirst', 'subtitle'],
  ['author', 'author'],
  ['authors', 'author'],
  ['by', 'author'],
  ['byline', 'author'],
  ['affiliation', 'affiliation'],
  ['organization', 'affiliation'],
  ['org', 'affiliation'],
  ['institution', 'affiliation'],
  ['date', 'dateLabel'],
  ['issue', 'dateLabel'],
  ['keywords', 'keywords'],
  ['index terms', 'keywords'],
  ['tags', 'keywords'],
  ['quote', 'pullQuote'],
  ['pullquote', 'pullQuote'],
  ['pull quote', 'pullQuote'],
  ['details', 'metaHighlights'],
  ['highlights', 'metaHighlights'],
  ['cta', 'ctaLabel'],
  ['url', 'ctaUrl'],
  ['link', 'ctaUrl'],
  ['contact', 'ctaUrl'],
  ['abstract', 'abstract'],
  ['summary', 'abstract'],
]);

function stripInlineMd(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,;:!?)]|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\s+/g, ' ')
    .trim();
}

function defaultPublicationFor(templateId: EditorialTemplateId): { pub: string; kicker: string } {
  switch (templateId) {
    case 'academic-ieee':
      return { pub: 'JOURNAL OF RESEARCH & ENGINEERING', kicker: 'RESEARCH PAPER' };
    case 'academic-apa':
      return { pub: 'RUNNING HEAD', kicker: 'ACADEMIC PAPER' };
    case 'opinion-oped':
      return { pub: 'THE EDITORIAL REVIEW', kicker: 'OPINION' };
    case 'news-broadsheet':
      return { pub: 'THE DAILY CHRONICLE', kicker: 'NEWS REPORT' };
    case 'magazine-feature':
      return { pub: 'FEATURE QUARTERLY', kicker: 'FEATURE STORY' };
    case 'promo-flyer':
      return { pub: 'SPECIAL ANNOUNCEMENT', kicker: 'FEATURED EVENT' };
    case 'exec-report':
      return { pub: 'EXECUTIVE BRIEFING', kicker: 'REPORT' };
    case 'newsletter':
      return { pub: 'THE WEEKLY DISPATCH', kicker: 'NEWSLETTER' };
  }
}

function isLikelyPlainHeading(line: string, prevWasBlank: boolean, nextIsBody: boolean): boolean {
  const t = line.trim();
  if (!prevWasBlank || !nextIsBody) return false;
  if (t.length < 3 || t.length > 72) return false;
  if (/[.!?]$/.test(t) && !/^[IVX]+\.|^\d+\./.test(t)) return false;
  // Numbered section heading like "1. Introduction" or "II. Methodology"
  if (/^(?:[IVX]{1,5}\.|[0-9]{1,2}(?:\.[0-9]{1,2})?\.?)\s+[A-ZÇĞİÖŞÜÄÖÜ]/.test(t)) {
    return t.split(/\s+/).length <= 10;
  }
  // Short ALL CAPS heading
  const letters = t.replace(/[^A-Za-zÇĞİÖŞÜçğıöşüÄÖÜäöüß]/g, '');
  if (letters.length >= 4 && letters === letters.toUpperCase() && t.split(/\s+/).length <= 8) {
    return true;
  }
  // Known section titles
  if (
    /^(abstract|summary|executive summary|introduction|background|methodology|methods|results|discussion|conclusion|conclusions|references|bibliography|acknowledgements|özet|giriş|yöntem|sonuç|kaynakça|zusammenfassung|einleitung|fazit|quellen)$/i.test(
      t.replace(/:$/, '')
    )
  ) {
    return true;
  }
  return false;
}

export function parseRawTextToEditorialDoc(
  rawText: string,
  templateId: EditorialTemplateId = 'magazine-feature'
): EditorialDocumentInput {
  const defaults = defaultPublicationFor(templateId);
  const doc: EditorialDocumentInput = {
    publicationName: defaults.pub,
    kicker: defaults.kicker,
    title: '',
    subtitle: '',
    author: '',
    affiliation: '',
    dateLabel: new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    abstract: '',
    keywords: [],
    pullQuote: '',
    metaHighlights: [],
    ctaLabel: '',
    ctaUrl: '',
    blocks: [],
  };

  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  let idx = 0;
  // Optional YAML fence `---`
  const hasYamlFence = lines[0]?.trim() === '---';
  if (hasYamlFence) idx = 1;

  // Parse leading Key: Value metadata lines
  while (idx < lines.length) {
    const raw = lines[idx].trim();
    if (hasYamlFence && raw === '---') {
      idx++;
      break;
    }
    if (!raw) {
      if (!hasYamlFence) {
        idx++;
        // Allow multiple blank lines or break if we already consumed metadata
        if (doc.title || doc.author || doc.publicationName !== defaults.pub) break;
        continue;
      }
      idx++;
      continue;
    }
    const kv = raw.match(/^([A-Za-z][A-Za-z\s]{1,18}):\s+(.+)$/);
    if (kv) {
      const mapped = FRONT_MATTER_KEYS.get(kv[1].trim().toLowerCase());
      if (mapped) {
        const val = stripInlineMd(kv[2].trim());
        if (mapped === 'keywords') {
          doc.keywords = val
            .split(/[,;|]/)
            .map((s) => s.trim())
            .filter(Boolean);
        } else if (mapped === 'metaHighlights') {
          doc.metaHighlights = val
            .split(/[|•·]/)
            .map((s) => s.trim())
            .filter(Boolean);
        } else if (mapped === 'publicationName') doc.publicationName = val;
        else if (mapped === 'kicker') doc.kicker = val;
        else if (mapped === 'title') doc.title = val;
        else if (mapped === 'subtitle') doc.subtitle = val;
        else if (mapped === 'author') doc.author = val;
        else if (mapped === 'affiliation') doc.affiliation = val;
        else if (mapped === 'dateLabel') doc.dateLabel = val;
        else if (mapped === 'pullQuote') doc.pullQuote = val.replace(/^["“]|["”]$/g, '');
        else if (mapped === 'ctaLabel') doc.ctaLabel = val;
        else if (mapped === 'ctaUrl') doc.ctaUrl = val;
        else if (mapped === 'abstract') doc.abstract = val;
        idx++;
        continue;
      }
    }
    break;
  }

  let inAbstractSection = false;
  let inReferencesSection = false;
  let refCounter = 1;
  let paragraphBuf: string[] = [];
  let prevWasBlank = true;

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = stripInlineMd(paragraphBuf.join(' '));
    paragraphBuf = [];
    if (!joined) return;

    if (inAbstractSection && !doc.abstract) {
      doc.abstract = joined;
      inAbstractSection = false;
      return;
    }
    if (inAbstractSection && doc.abstract && doc.abstract.length < 700) {
      doc.abstract = `${doc.abstract} ${joined}`;
      return;
    }
    if (inReferencesSection) {
      const refMatch = joined.match(/^\[(\d+)\]\s*(.+)$/);
      if (refMatch) {
        doc.blocks.push({
          kind: 'reference',
          index: Number(refMatch[1]) || refCounter++,
          text: refMatch[2].trim(),
        });
      } else {
        doc.blocks.push({ kind: 'reference', index: refCounter++, text: joined });
      }
      return;
    }

    // Inline "Abstract: ..." prefix inside plain prose
    const absInline = joined.match(/^(?:abstract|executive summary|özet|zusammenfassung)\s*[:—-]\s+(.+)$/i);
    if (absInline && !doc.abstract) {
      doc.abstract = absInline[1].trim();
      return;
    }
    const kwInline = joined.match(/^(?:keywords|index terms|anahtar kelimeler|schlüsselwörter)\s*[:—-]\s+(.+)$/i);
    if (kwInline && doc.keywords.length === 0) {
      doc.keywords = kwInline[1]
        .split(/[,;|]/)
        .map((s) => s.trim())
        .filter(Boolean);
      return;
    }
    const calloutMatch = joined.match(/^(?:NOTE|TIP|HIGHLIGHT|BOX|FAST FACTS|NOT|HINWEIS)\s*:\s+(.+)$/i);
    if (calloutMatch) {
      const body = calloutMatch[1].trim();
      const dashSplit = body.split(/\s+[—–-]\s+/);
      if (dashSplit.length >= 2 && dashSplit[0].length <= 42) {
        doc.blocks.push({
          kind: 'callout',
          title: dashSplit[0].trim(),
          text: dashSplit.slice(1).join(' — ').trim(),
        });
      } else {
        doc.blocks.push({ kind: 'callout', title: 'Key Note', text: body });
      }
      return;
    }

    doc.blocks.push({ kind: 'paragraph', text: joined });
  };

  while (idx < lines.length) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      prevWasBlank = true;
      idx++;
      continue;
    }

    // Horizontal divider
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      flushParagraph();
      inAbstractSection = false;
      doc.blocks.push({ kind: 'divider' });
      prevWasBlank = true;
      idx++;
      continue;
    }

    // Markdown heading
    const mdHead = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (mdHead) {
      flushParagraph();
      const level = mdHead[1].length as 1 | 2 | 3;
      const headText = stripInlineMd(mdHead[2]);

      if (level === 1 && !doc.title) {
        doc.title = headText;
        prevWasBlank = true;
        idx++;
        continue;
      }
      if (
        level === 2 &&
        doc.title &&
        !doc.subtitle &&
        doc.blocks.length === 0 &&
        !doc.abstract &&
        !/^(abstract|summary|executive summary|introduction|references|özet|giriş|einleitung)$/i.test(
          headText
        ) &&
        headText.split(/\s+/).length >= 5
      ) {
        doc.subtitle = headText;
        prevWasBlank = true;
        idx++;
        continue;
      }
      if (/^(abstract|executive summary|özet|zusammenfassung)$/i.test(headText) && !doc.abstract) {
        inAbstractSection = true;
        inReferencesSection = false;
        prevWasBlank = true;
        idx++;
        continue;
      }
      inAbstractSection = false;
      inReferencesSection = /^(references|bibliography|works cited|kaynakça|quellen)$/i.test(
        headText
      );
      doc.blocks.push({ kind: 'heading', level, text: headText });
      prevWasBlank = true;
      idx++;
      continue;
    }

    // Blockquote (`> ...`)
    if (trimmed.startsWith('>')) {
      flushParagraph();
      const quoteLines: string[] = [];
      while (idx < lines.length && lines[idx].trim().startsWith('>')) {
        quoteLines.push(stripInlineMd(lines[idx].trim().replace(/^>\s?/, '')));
        idx++;
      }
      const fullQuote = quoteLines.join(' ').trim();
      if (fullQuote) {
        const cleanQ = fullQuote.replace(/^["“]|["”]$/g, '');
        doc.blocks.push({ kind: 'quote', text: cleanQ });
        if (!doc.pullQuote && cleanQ.length >= 24 && cleanQ.length <= 220) {
          doc.pullQuote = cleanQ;
        }
      }
      prevWasBlank = true;
      continue;
    }

    // Reference item `[1] ...`
    const bracketRef = trimmed.match(/^\[(\d+)\]\s+(.+)$/);
    if (bracketRef && (inReferencesSection || doc.blocks.length > 0)) {
      flushParagraph();
      inReferencesSection = true;
      doc.blocks.push({
        kind: 'reference',
        index: Number(bracketRef[1]) || refCounter++,
        text: stripInlineMd(bracketRef[2]),
      });
      prevWasBlank = false;
      idx++;
      continue;
    }

    // Bullet list
    if (/^(?:[-*•–])\s+(.+)$/.test(trimmed)) {
      flushParagraph();
      inAbstractSection = false;
      const items: string[] = [];
      while (idx < lines.length) {
        const m = lines[idx].trim().match(/^(?:[-*•–])\s+(.+)$/);
        if (!m) break;
        items.push(stripInlineMd(m[1]));
        idx++;
      }
      if (items.length > 0) doc.blocks.push({ kind: 'bullets', items });
      prevWasBlank = true;
      continue;
    }

    // Numbered list (`1. ...` when consecutive or body items)
    const numMatch = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
    const nextTrim = (lines[idx + 1] || '').trim();
    if (numMatch && (/^\d{1,2}[.)]\s+/.test(nextTrim) || numMatch[2].length > 48)) {
      flushParagraph();
      inAbstractSection = false;
      const items: string[] = [];
      while (idx < lines.length) {
        const m = lines[idx].trim().match(/^\d{1,2}[.)]\s+(.+)$/);
        if (!m) break;
        items.push(stripInlineMd(m[1]));
        idx++;
      }
      if (items.length > 0) doc.blocks.push({ kind: 'numbered', items });
      prevWasBlank = true;
      continue;
    }

    // Plain-text smart title / byline / heading detection (when user pastes raw unformatted text!)
    if (!doc.title && doc.blocks.length === 0 && paragraphBuf.length === 0) {
      if (trimmed.length <= 130 && !/[.!?]\s+[A-Z]/.test(trimmed)) {
        doc.title = stripInlineMd(trimmed);
        prevWasBlank = true;
        idx++;
        continue;
      }
    }

    if (
      doc.title &&
      !doc.author &&
      doc.blocks.length === 0 &&
      paragraphBuf.length === 0 &&
      /^(?:by|author|written by|words by|yazan|von)\s+.{2,80}$/i.test(trimmed)
    ) {
      doc.author = stripInlineMd(trimmed);
      prevWasBlank = true;
      idx++;
      continue;
    }

    if (
      doc.title &&
      !doc.subtitle &&
      doc.blocks.length === 0 &&
      paragraphBuf.length === 0 &&
      trimmed.length <= 150 &&
      nextTrim === '' &&
      lines.slice(idx + 1).some((l) => l.trim().length > 40) &&
      !isLikelyPlainHeading(trimmed, true, true)
    ) {
      doc.subtitle = stripInlineMd(trimmed);
      prevWasBlank = true;
      idx++;
      continue;
    }

    const nextNonEmpty = lines.slice(idx + 1).find((l) => l.trim().length > 0) || '';
    if (isLikelyPlainHeading(trimmed, prevWasBlank, nextNonEmpty.trim().length > 0)) {
      flushParagraph();
      const headClean = stripInlineMd(trimmed.replace(/:$/, ''));
      if (/^(abstract|executive summary|özet|zusammenfassung)$/i.test(headClean) && !doc.abstract) {
        inAbstractSection = true;
        inReferencesSection = false;
      } else {
        inAbstractSection = false;
        inReferencesSection = /^(references|bibliography|kaynakça|quellen)$/i.test(headClean);
        doc.blocks.push({ kind: 'heading', level: 2, text: headClean });
      }
      prevWasBlank = true;
      idx++;
      continue;
    }

    paragraphBuf.push(trimmed);
    prevWasBlank = false;
    idx++;
  }

  flushParagraph();

  if (!doc.title) {
    const firstPara = doc.blocks.find((b) => b.kind === 'paragraph');
    if (firstPara && firstPara.kind === 'paragraph') {
      const sentence = firstPara.text.split(/(?<=[.!?])\s+/)[0] || firstPara.text;
      doc.title = sentence.length <= 90 ? sentence : `${sentence.slice(0, 84).trim()}…`;
    } else {
      doc.title = 'Untitled Document';
    }
  }

  // Opportunistically harvest a quoted sentence for templates that showcase a pull-quote
  if (!doc.pullQuote && (templateId === 'opinion-oped' || templateId === 'magazine-feature')) {
    for (const blk of doc.blocks) {
      if (blk.kind === 'paragraph') {
        const qm = blk.text.match(/[“"]([^”"]{36,160})[”"]/);
        if (qm) {
          doc.pullQuote = qm[1].trim();
          break;
        }
      }
    }
  }

  return doc;
}

export function serializeEditorialDocToRawText(doc: EditorialDocumentInput): string {
  const out: string[] = [];
  if (doc.publicationName.trim()) out.push(`Publication: ${doc.publicationName.trim()}`);
  if (doc.kicker.trim()) out.push(`Kicker: ${doc.kicker.trim()}`);
  if (doc.author.trim()) out.push(`Author: ${doc.author.trim()}`);
  if (doc.affiliation.trim()) out.push(`Affiliation: ${doc.affiliation.trim()}`);
  if (doc.dateLabel.trim()) out.push(`Date: ${doc.dateLabel.trim()}`);
  if (doc.keywords.length > 0) out.push(`Keywords: ${doc.keywords.join(', ')}`);
  if (doc.pullQuote.trim()) out.push(`Quote: ${doc.pullQuote.trim()}`);
  if (doc.metaHighlights.length > 0) out.push(`Details: ${doc.metaHighlights.join(' | ')}`);
  if (doc.ctaLabel.trim()) out.push(`CTA: ${doc.ctaLabel.trim()}`);
  if (doc.ctaUrl.trim()) out.push(`URL: ${doc.ctaUrl.trim()}`);

  if (out.length > 0) out.push('');
  if (doc.title.trim()) out.push(`# ${doc.title.trim()}`);
  if (doc.subtitle.trim()) out.push(`## ${doc.subtitle.trim()}`);

  if (doc.abstract.trim()) {
    out.push('', '## Abstract', doc.abstract.trim());
  }

  let wroteRefHead = false;
  for (const b of doc.blocks) {
    if (b.kind === 'heading') {
      const hashes = '#'.repeat(Math.max(2, Math.min(3, b.level)));
      out.push('', `${hashes} ${b.text}`);
      if (/^(references|bibliography|kaynakça|quellen)$/i.test(b.text.trim())) {
        wroteRefHead = true;
      }
    } else if (b.kind === 'paragraph') {
      out.push('', b.text);
    } else if (b.kind === 'quote') {
      out.push('', `> "${b.text}"`);
    } else if (b.kind === 'callout') {
      out.push('', `NOTE: ${b.title ? `${b.title} — ` : ''}${b.text}`);
    } else if (b.kind === 'bullets') {
      out.push('', ...b.items.map((it) => `- ${it}`));
    } else if (b.kind === 'numbered') {
      out.push('', ...b.items.map((it, i) => `${i + 1}. ${it}`));
    } else if (b.kind === 'divider') {
      out.push('', '---');
    } else if (b.kind === 'reference') {
      if (!wroteRefHead) {
        out.push('', '## References');
        wroteRefHead = true;
      }
      out.push(`[${b.index}] ${b.text}`);
    }
  }
  return out.join('\n').trim() + '\n';
}

/* ============================================================================
 * Extract Structured Reflowable Text from Open PDF (`pdfjs-dist`) or `.docx`
 * ========================================================================== */

export async function extractStructuredTextFromPdfProxy(
  pdfProxy: PDFDocumentProxy,
  maxPages = 40
): Promise<string> {
  const numPages = Math.min(pdfProxy.numPages, maxPages);
  interface TextRow {
    y: number;
    fontSize: number;
    text: string;
  }
  const allFontSizes: number[] = [];
  const pageRows: TextRow[][] = [];

  for (let p = 1; p <= numPages; p++) {
    const page = await pdfProxy.getPage(p);
    const tc = await page.getTextContent();
    const rawItems = (tc.items as Array<{ str?: string; transform?: number[]; height?: number }>)
      .filter((it) => typeof it.str === 'string' && it.str.trim().length > 0);

    const rows: Array<{ y: number; sizeSum: number; count: number; parts: Array<{ x: number; s: string }> }> = [];
    for (const it of rawItems) {
      const tr = it.transform || [12, 0, 0, 12, 0, 0];
      const x = tr[4] || 0;
      const y = tr[5] || 0;
      const fs = Math.max(6, Math.hypot(tr[0] || 0, tr[1] || 0) || it.height || 10);
      allFontSizes.push(Math.round(fs * 2) / 2);

      const existing = rows.find((r) => Math.abs(r.y - y) <= Math.max(2.5, fs * 0.42));
      if (existing) {
        existing.parts.push({ x, s: it.str || '' });
        existing.sizeSum += fs;
        existing.count += 1;
      } else {
        rows.push({ y, sizeSum: fs, count: 1, parts: [{ x, s: it.str || '' }] });
      }
    }

    rows.sort((a, b) => b.y - a.y);
    const mapped: TextRow[] = rows
      .map((r) => {
        r.parts.sort((a, b) => a.x - b.x);
        const text = r.parts
          .map((pt) => pt.s)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        return { y: r.y, fontSize: r.sizeSum / Math.max(1, r.count), text };
      })
      .filter((r) => r.text.length > 0);
    pageRows.push(mapped);
  }

  // Determine median body font size so significantly larger lines promote to # / ## headings
  allFontSizes.sort((a, b) => a - b);
  const bodySize = allFontSizes.length > 0 ? allFontSizes[Math.floor(allFontSizes.length * 0.45)] : 11;

  const out: string[] = [];
  let titleEmitted = false;

  for (const rows of pageRows) {
    let para: string[] = [];
    let prevY: number | null = null;

    const flush = () => {
      if (para.length > 0) {
        out.push(para.join(' ').replace(/\s+/g, ' ').trim(), '');
        para = [];
      }
    };

    for (const row of rows) {
      // Skip obvious solitary page numbers
      if (/^(?:page\s+)?\d{1,3}(?:\s*\/\s*\d{1,3})?$/i.test(row.text)) continue;

      const isBigTitle = !titleEmitted && row.fontSize >= bodySize * 1.45 && row.text.length <= 140;
      const isHeading = row.fontSize >= bodySize * 1.2 && row.text.length <= 110;
      const isBullet = /^(?:[-*•▪●])\s+/.test(row.text);

      if (isBigTitle) {
        flush();
        out.push(`# ${row.text}`, '');
        titleEmitted = true;
        prevY = row.y;
        continue;
      }
      if (isHeading) {
        flush();
        out.push(`## ${row.text}`, '');
        prevY = row.y;
        continue;
      }
      if (isBullet) {
        flush();
        out.push(`- ${row.text.replace(/^(?:[-*•▪●])\s+/, '')}`);
        prevY = row.y;
        continue;
      }

      if (prevY !== null && Math.abs(prevY - row.y) > row.fontSize * 1.9) {
        flush();
      }
      para.push(row.text);
      prevY = row.y;
    }
    flush();
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

export async function extractTextFromDocxBytes(docxBytes: Uint8Array): Promise<string> {
  const entries = await extractZipEntries(docxBytes);
  let docBytes: Uint8Array | undefined;
  for (const [name, bytes] of entries.entries()) {
    if (name.toLowerCase() === 'word/document.xml') {
      docBytes = bytes;
      break;
    }
  }
  if (!docBytes) {
    throw new Error('Invalid .docx file: word/document.xml not found.');
  }
  const xml = new TextDecoder('utf-8').decode(docBytes);
  const paras = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) || [];
  const out: string[] = [];

  for (const pXml of paras) {
    const styleMatch = pXml.match(/<w:pStyle[^>]*w:val="([^"]+)"/i);
    const styleName = (styleMatch?.[1] || '').toLowerCase();
    const isList = /<w:numPr[\s>]/.test(pXml) || styleName.includes('list');

    const runs = Array.from(pXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)).map((m) =>
      decodeXmlEntities(m[1])
    );
    const text = runs.join('').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    if (styleName === 'title' || styleName === 'heading1' || styleName === 'heading 1') {
      out.push(`# ${text}`, '');
    } else if (styleName === 'subtitle' || styleName === 'heading2' || styleName === 'heading 2') {
      out.push(`## ${text}`, '');
    } else if (styleName === 'heading3' || styleName === 'heading 3') {
      out.push(`### ${text}`, '');
    } else if (styleName.includes('quote')) {
      out.push(`> ${text}`, '');
    } else if (isList) {
      out.push(`- ${text}`);
    } else {
      out.push(text, '');
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ============================================================================
 * Vector PDF Font Resolution (Standard 14 + Unicode Font Vault CIDFonts)
 * ========================================================================== */

interface ResolvedFontSet {
  body: PDFFont;
  bodyBold: PDFFont;
  bodyItalic: PDFFont;
  heading: PDFFont;
  headingItalic: PDFFont;
  fauxBoldBody: boolean;
  fauxBoldHeading: boolean;
  usedUnicodeFont: boolean;
}

function collectAllDocumentText(doc: EditorialDocumentInput): string {
  const parts = [
    doc.publicationName,
    doc.kicker,
    doc.title,
    doc.subtitle,
    doc.author,
    doc.affiliation,
    doc.dateLabel,
    doc.abstract,
    doc.pullQuote,
    doc.ctaLabel,
    doc.ctaUrl,
    doc.heroImageCaption || '',
    ...doc.keywords,
    ...doc.metaHighlights,
  ];
  for (const b of doc.blocks) {
    if (b.kind === 'heading' || b.kind === 'paragraph' || b.kind === 'quote' || b.kind === 'reference') {
      parts.push(b.text);
    } else if (b.kind === 'callout') {
      parts.push(b.title || '', b.text);
    } else if (b.kind === 'bullets' || b.kind === 'numbered') {
      parts.push(...b.items);
    }
  }
  return parts.join('\n');
}

function countWordsInDoc(doc: EditorialDocumentInput): number {
  const raw = collectAllDocumentText(doc).trim();
  if (!raw) return 0;
  return raw.split(/\s+/).filter(Boolean).length;
}

function sanitizeForPdfFont(font: PDFFont, text: string): string {
  const normalized = text.replace(/[\r\n\t]+/g, ' ');
  if (!normalized) return '';
  if (canPdfFontEncodeText(font, normalized)) return normalized;

  // Strip/replace individual unsupported codepoints (e.g. exotic emoji) safely
  let out = '';
  for (const ch of normalized) {
    if (canPdfFontEncodeText(font, ch)) {
      out += ch;
    } else if (ch === '—' || ch === '–') {
      out += '-';
    } else if (ch === '“' || ch === '”') {
      out += '"';
    } else if (ch === '‘' || ch === '’') {
      out += "'";
    } else if (ch === '…') {
      out += '...';
    } else if (ch === '•' || ch === '·') {
      out += '*';
    } else if (ch === '₺') {
      out += 'TL';
    } else {
      out += ' ';
    }
  }
  return out;
}

async function resolveEditorialFonts(
  pdfDoc: PDFDocument,
  style: EditorialStyleOptions,
  needsUnicode: boolean,
  vaultFonts: VaultFontEntry[]
): Promise<ResolvedFontSet> {
  const wantCustomHeading = style.customHeadingFontId;
  const wantCustomBody = style.customBodyFontId;

  const isSerifBody =
    style.fontPairing === 'editorial-serif' ||
    style.fontPairing === 'classic-press' ||
    style.fontPairing === 'academic-serif';
  const isSerifHeading =
    style.fontPairing === 'editorial-serif' ||
    style.fontPairing === 'academic-serif';

  // Embed standard 14 fallbacks first (lightweight & fast)
  const stdBody = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRoman : StandardFonts.Helvetica
  );
  const stdBodyBold = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );
  const stdBodyItalic = await pdfDoc.embedFont(
    isSerifBody ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique
  );
  const stdHead = await pdfDoc.embedFont(
    isSerifHeading ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );
  const stdHeadItalic = await pdfDoc.embedFont(
    isSerifHeading ? StandardFonts.TimesRomanBoldItalic : StandardFonts.HelveticaBoldOblique
  );

  const shouldEmbedUnicodeBody = Boolean(wantCustomBody) || needsUnicode;
  const shouldEmbedUnicodeHead = Boolean(wantCustomHeading) || needsUnicode;

  if (!shouldEmbedUnicodeBody && !shouldEmbedUnicodeHead) {
    return {
      body: stdBody,
      bodyBold: stdBodyBold,
      bodyItalic: stdBodyItalic,
      heading: stdHead,
      headingItalic: stdHeadItalic,
      fauxBoldBody: false,
      fauxBoldHeading: false,
      usedUnicodeFont: false,
    };
  }

  let customBodyFont: PDFFont | null = null;
  let customHeadFont: PDFFont | null = null;
  let fontkitRegistered = false;

  const tryEmbedVaultFont = async (fontId: string | null | undefined): Promise<PDFFont | null> => {
    if (!fontId) return null;
    const resolved = await resolveVaultFontBytesById(fontId, vaultFonts);
    if (!resolved) return null;
    if (!fontkitRegistered) {
      const fk = await getPdfLibFontkit();
      pdfDoc.registerFontkit(fk);
      fontkitRegistered = true;
    }
    return pdfDoc.embedFont(resolved.bytes, { subset: true });
  };

  if (shouldEmbedUnicodeBody) {
    const targetBodyId =
      wantCustomBody || (isSerifBody ? BUILTIN_NOTO_SERIF_ID : BUILTIN_NOTO_SANS_ID);
    try {
      customBodyFont = await tryEmbedVaultFont(targetBodyId);
      if (!customBodyFont && vaultFonts.length > 0) {
        customBodyFont = await tryEmbedVaultFont(vaultFonts[0].id);
      }
    } catch {
      customBodyFont = null;
    }
  }

  if (shouldEmbedUnicodeHead) {
    const targetHeadId =
      wantCustomHeading || (isSerifHeading ? BUILTIN_NOTO_SERIF_ID : BUILTIN_NOTO_SANS_ID);
    const sameAsBody =
      customBodyFont &&
      targetHeadId ===
        (wantCustomBody || (isSerifBody ? BUILTIN_NOTO_SERIF_ID : BUILTIN_NOTO_SANS_ID));
    if (sameAsBody) {
      customHeadFont = customBodyFont;
    } else {
      try {
        customHeadFont = await tryEmbedVaultFont(targetHeadId);
        if (!customHeadFont && customBodyFont) customHeadFont = customBodyFont;
      } catch {
        customHeadFont = customBodyFont;
      }
    }
  }

  const usedUnicode = Boolean(customBodyFont || customHeadFont);
  return {
    body: customBodyFont || stdBody,
    bodyBold: customBodyFont || stdBodyBold,
    bodyItalic: customBodyFont || stdBodyItalic,
    heading: customHeadFont || stdHead,
    headingItalic: customHeadFont || stdHeadItalic,
    fauxBoldBody: Boolean(customBodyFont),
    fauxBoldHeading: Boolean(customHeadFont),
    usedUnicodeFont: usedUnicode,
  };
}

/* ============================================================================
 * Vector Drawing & Word-Wrap Helpers (Supports Justify, Faux-Bold & Drop Caps)
 * ========================================================================== */

function drawTextSafe(
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    color: [number, number, number];
    fauxBold?: boolean;
  }
) {
  const safe = sanitizeForPdfFont(opts.font, text);
  if (!safe) return;
  const [r, g, b] = opts.color;
  if (opts.fauxBold) {
    // True single-string FillAndOutline rendering (crisp visual weight, NO duplicate copy-paste glyphs!)
    page.pushOperators(
      pushGraphicsState(),
      setTextRenderingMode(TextRenderingMode.FillAndOutline),
      setLineWidth(Math.max(0.18, opts.size * 0.028)),
      setStrokingRgbColor(r, g, b)
    );
    page.drawText(safe, {
      x: opts.x,
      y: opts.y,
      size: opts.size,
      font: opts.font,
      color: rgb(r, g, b),
    });
    page.pushOperators(popGraphicsState());
    return;
  }
  page.drawText(safe, {
    x: opts.x,
    y: opts.y,
    size: opts.size,
    font: opts.font,
    color: rgb(r, g, b),
  });
}

function measureWidth(font: PDFFont, text: string, size: number): number {
  const safe = sanitizeForPdfFont(font, text);
  if (!safe) return 0;
  try {
    return font.widthOfTextAtSize(safe, size);
  } catch {
    return safe.length * size * 0.5;
  }
}

function wrapTextToWidths(
  font: PDFFont,
  text: string,
  size: number,
  getLineMaxWidth: (lineIndex: number) => number
): string[] {
  const cleaned = sanitizeForPdfFont(font, text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current) {
      lines.push(current);
      current = '';
    }
  };

  for (const word of words) {
    const maxW = Math.max(24, getLineMaxWidth(lines.length));
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(font, candidate, size) <= maxW) {
      current = candidate;
      continue;
    }

    if (current) {
      pushCurrent();
    }

    const nextMaxW = Math.max(24, getLineMaxWidth(lines.length));
    if (measureWidth(font, word, size) <= nextMaxW) {
      current = word;
    } else {
      // Break overly long unbroken token (e.g. URL) cleanly across lines
      let chunk = '';
      for (const ch of word) {
        if (chunk && measureWidth(font, chunk + ch, size) > nextMaxW) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      current = chunk;
    }
  }
  pushCurrent();
  return lines;
}

function drawJustifiedLine(
  page: PDFPage,
  line: string,
  opts: {
    x: number;
    y: number;
    maxWidth: number;
    size: number;
    font: PDFFont;
    color: [number, number, number];
    justify: boolean;
  }
) {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;
  if (!opts.justify || words.length === 1) {
    drawTextSafe(page, line, opts);
    return;
  }
  const baseSpaceW = measureWidth(opts.font, ' ', opts.size);
  const wordsW = words.reduce((acc, w) => acc + measureWidth(opts.font, w, opts.size), 0);
  const naturalGapTotal = opts.maxWidth - wordsW;
  const gap = naturalGapTotal / (words.length - 1);
  // Clamp stretch to avoid ugly "rivers" in narrow 3-column news text
  if (gap <= baseSpaceW * 0.8 || gap > baseSpaceW * 3.1) {
    drawTextSafe(page, line, opts);
    return;
  }
  let cursorX = opts.x;
  for (let i = 0; i < words.length; i++) {
    drawTextSafe(page, words[i], {
      x: cursorX,
      y: opts.y,
      size: opts.size,
      font: opts.font,
      color: opts.color,
    });
    cursorX += measureWidth(opts.font, words[i], opts.size) + gap;
  }
}

function toRomanNumeral(num: number): string {
  const table: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function mixWithWhite(rgbUnit: [number, number, number], whiteRatio: number): [number, number, number] {
  const w = Math.max(0, Math.min(1, whiteRatio));
  return [
    rgbUnit[0] * (1 - w) + w,
    rgbUnit[1] * (1 - w) + w,
    rgbUnit[2] * (1 - w) + w,
  ];
}

function sanitizeFilenameSlug(title: string): string {
  const slug = title
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return slug || 'Editorial-Document';
}

/* ============================================================================
 * Main Multi-Page, Multi-Column Vector PDF Typesetter
 * ========================================================================== */

export async function renderEditorialPdf(
  docInput: EditorialDocumentInput,
  style: EditorialStyleOptions,
  opts?: { vaultFonts?: VaultFontEntry[]; autoUnicodeFallback?: boolean }
): Promise<EditorialPdfRenderResult> {
  const vaultFonts = opts?.vaultFonts ?? [];
  const autoUnicode = opts?.autoUnicodeFallback ?? true;
  const pageDims = EDITORIAL_PAGE_DIMS_PT[style.pageSize] || EDITORIAL_PAGE_DIMS_PT.a4;
  const pageW = pageDims.width;
  const pageH = pageDims.height;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(docInput.title || 'Editorial Document');
  if (docInput.author) pdfDoc.setAuthor(docInput.author);
  if (docInput.subtitle) pdfDoc.setSubject(docInput.subtitle);
  if (docInput.keywords.length > 0) pdfDoc.setKeywords(docInput.keywords);
  pdfDoc.setCreator('pullMyDesk — Editorial Template & Reflow Engine');
  pdfDoc.setProducer('pullMyDesk (100% Local Vector)');

  const fullText = collectAllDocumentText(docInput);
  const needsUnicode = autoUnicode && hasNonWinAnsiChars(fullText);
  const fonts = await resolveEditorialFonts(pdfDoc, style, needsUnicode, vaultFonts);

  const accent = hexToRgbUnit(style.accentHex || '#3d3a8c');
  const accentTint = mixWithWhite(accent, 0.91);
  const accentSoftBorder = mixWithWhite(accent, 0.65);
  const inkMain: [number, number, number] = [0.11, 0.12, 0.16];
  const inkMuted: [number, number, number] = [0.36, 0.38, 0.44];
  const ruleGray: [number, number, number] = [0.78, 0.8, 0.84];
  const cardBg: [number, number, number] = [0.96, 0.965, 0.975];
  const white: [number, number, number] = [1, 1, 1];

  const isA5 = style.pageSize === 'a5';
  const marginScale = isA5 ? 0.72 : 1;
  const marginX =
    (style.marginPreset === 'compact' ? 38 : style.marginPreset === 'wide' ? 66 : 48) * marginScale;
  const marginTop = (style.runningHeaderFooter ? 52 : 38) * marginScale;
  const marginBottom = (style.runningHeaderFooter ? 46 : 34) * marginScale;
  const contentW = pageW - marginX * 2;
  const colCount = style.columns;
  const gutterW = colCount === 3 ? 15 * marginScale : colCount === 2 ? 20 * marginScale : 0;
  const colW = (contentW - gutterW * (colCount - 1)) / colCount;

  // Optional Hero / Lead image embed
  let heroImg: PDFImage | null = null;
  if (docInput.heroImageBytes && docInput.heroImageBytes.byteLength > 0) {
    try {
      const b = docInput.heroImageBytes;
      const isPng =
        docInput.heroImageMime === 'image/png' ||
        (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47);
      heroImg = isPng ? await pdfDoc.embedPng(b) : await pdfDoc.embedJpg(b);
    } catch {
      heroImg = null;
    }
  }

  const pages: PDFPage[] = [];
  const columnTopByPage: number[] = [];

  let activePage = pdfDoc.addPage([pageW, pageH]);
  pages.push(activePage);
  let cursorY = pageH - (style.templateId === 'promo-flyer' || style.templateId === 'magazine-feature' ? 0 : 40 * marginScale);

  const drawHeroImage = (page: PDFPage, x: number, topY: number, boxW: number, maxH: number): number => {
    if (!heroImg) return topY;
    const aspect = heroImg.width / Math.max(1, heroImg.height);
    let drawW = boxW;
    let drawH = drawW / Math.max(0.25, aspect);
    if (drawH > maxH) {
      drawH = maxH;
      drawW = Math.min(boxW, drawH * aspect);
    }
    const drawX = x + (boxW - drawW) / 2;
    const drawY = topY - drawH;
    page.drawRectangle({
      x,
      y: drawY,
      width: boxW,
      height: drawH,
      color: rgb(cardBg[0], cardBg[1], cardBg[2]),
    });
    page.drawImage(heroImg, { x: drawX, y: drawY, width: drawW, height: drawH });
    let nextY = drawY - 4;
    if (docInput.heroImageCaption?.trim()) {
      const capSize = 7.6;
      const capLines = wrapTextToWidths(fonts.bodyItalic, docInput.heroImageCaption.trim(), capSize, () => boxW);
      for (const cl of capLines.slice(0, 2)) {
        nextY -= capSize * 1.25;
        drawTextSafe(page, cl, {
          x,
          y: nextY,
          size: capSize,
          font: fonts.bodyItalic,
          color: inkMuted,
        });
      }
      nextY -= 4;
    }
    return nextY - 8;
  };

  /* --------------------------------------------------------------------------
   * Render Template-Specific Masthead / Title Header on Page 1
   * ------------------------------------------------------------------------ */
  const tpl = style.templateId;
  const sizeBoost = isA5 ? 0.8 : 1;

  if (tpl === 'magazine-feature' || tpl === 'promo-flyer') {
    const isFlyer = tpl === 'promo-flyer';
    const titleSize = (isFlyer ? 26 : 24) * sizeBoost;
    const subSize = (isFlyer ? 11.5 : 10.8) * sizeBoost;
    const titleLines = wrapTextToWidths(fonts.heading, docInput.title, titleSize, () => contentW);
    const subLines = docInput.subtitle
      ? wrapTextToWidths(fonts.bodyItalic, docInput.subtitle, subSize, () => contentW * 0.94)
      : [];

    const bandPadTop = (isFlyer ? 34 : 30) * marginScale;
    const bandPadBottom = (isFlyer ? 24 : 22) * marginScale;
    const metaRowH = docInput.author || docInput.dateLabel ? 18 : 0;
    const bandH =
      bandPadTop +
      20 +
      titleLines.length * titleSize * 1.16 +
      (subLines.length > 0 ? 8 + subLines.length * subSize * 1.32 : 0) +
      metaRowH +
      bandPadBottom;

    activePage.drawRectangle({
      x: 0,
      y: pageH - bandH,
      width: pageW,
      height: bandH,
      color: rgb(accent[0], accent[1], accent[2]),
    });

    // Subtle light strip along the very bottom of the header band
    activePage.drawRectangle({
      x: 0,
      y: pageH - bandH,
      width: pageW,
      height: 3.5,
      color: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
    });

    let hy = pageH - bandPadTop;
    const kickerText = [docInput.publicationName, docInput.kicker]
      .filter(Boolean)
      .join('  ·  ')
      .toUpperCase();
    if (kickerText) {
      drawTextSafe(activePage, kickerText, {
        x: marginX,
        y: hy,
        size: 7.8 * sizeBoost,
        font: fonts.heading,
        color: mixWithWhite(accent, 0.8),
        fauxBold: fonts.fauxBoldHeading,
      });
    }
    hy -= 16 + titleSize * 0.85;

    for (const tl of titleLines) {
      drawTextSafe(activePage, tl, {
        x: marginX,
        y: hy,
        size: titleSize,
        font: fonts.heading,
        color: white,
        fauxBold: fonts.fauxBoldHeading,
      });
      hy -= titleSize * 1.16;
    }

    if (subLines.length > 0) {
      hy -= 4;
      for (const sl of subLines) {
        drawTextSafe(activePage, sl, {
          x: marginX,
          y: hy,
          size: subSize,
          font: fonts.bodyItalic,
          color: mixWithWhite(accent, 0.86),
        });
        hy -= subSize * 1.32;
      }
    }

    const byMeta = [docInput.author, docInput.affiliation, docInput.dateLabel]
      .filter(Boolean)
      .join('  ·  ');
    if (byMeta) {
      hy -= 6;
      drawTextSafe(activePage, byMeta, {
        x: marginX,
        y: hy,
        size: 8.2 * sizeBoost,
        font: fonts.body,
        color: mixWithWhite(accent, 0.78),
      });
    }

    cursorY = pageH - bandH - 18 * marginScale;

    // Flyer key details highlight strip
    if (isFlyer && docInput.metaHighlights.length > 0) {
      const pillCount = Math.min(4, docInput.metaHighlights.length);
      const pillGap = 8;
      const pillW = (contentW - pillGap * (pillCount - 1)) / pillCount;
      const pillH = 26;
      for (let i = 0; i < pillCount; i++) {
        const px = marginX + i * (pillW + pillGap);
        activePage.drawRectangle({
          x: px,
          y: cursorY - pillH,
          width: pillW,
          height: pillH,
          color: rgb(accentTint[0], accentTint[1], accentTint[2]),
          borderColor: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
          borderWidth: 0.75,
        });
        const label = docInput.metaHighlights[i];
        const lSize = 8.4 * sizeBoost;
        const lw = measureWidth(fonts.bodyBold, label, lSize);
        drawTextSafe(activePage, label, {
          x: px + Math.max(6, (pillW - lw) / 2),
          y: cursorY - pillH + 9,
          size: lSize,
          font: fonts.bodyBold,
          color: accent,
          fauxBold: fonts.fauxBoldBody,
        });
      }
      cursorY -= pillH + 14;
    }

    if (heroImg) {
      cursorY = drawHeroImage(activePage, marginX, cursorY, contentW, isFlyer ? 190 : 210);
    }
  } else if (tpl === 'news-broadsheet') {
    // Classic newspaper nameplate
    const pubText = (docInput.publicationName || 'THE DAILY CHRONICLE').toUpperCase();
    const pubSize = 20 * sizeBoost;
    const pubW = measureWidth(fonts.heading, pubText, pubSize);
    drawTextSafe(activePage, pubText, {
      x: marginX + Math.max(0, (contentW - pubW) / 2),
      y: cursorY - pubSize * 0.75,
      size: pubSize,
      font: fonts.heading,
      color: inkMain,
      fauxBold: fonts.fauxBoldHeading,
    });
    cursorY -= pubSize + 4;

    // Double masthead rule + edition line
    activePage.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: marginX + contentW, y: cursorY },
      thickness: 1.6,
      color: rgb(inkMain[0], inkMain[1], inkMain[2]),
    });
    cursorY -= 12;
    drawTextSafe(activePage, (docInput.kicker || 'NEWS').toUpperCase(), {
      x: marginX,
      y: cursorY,
      size: 7.4,
      font: fonts.heading,
      color: accent,
      fauxBold: fonts.fauxBoldHeading,
    });
    if (docInput.dateLabel) {
      const dw = measureWidth(fonts.body, docInput.dateLabel, 7.4);
      drawTextSafe(activePage, docInput.dateLabel, {
        x: marginX + contentW - dw,
        y: cursorY,
        size: 7.4,
        font: fonts.body,
        color: inkMuted,
      });
    }
    cursorY -= 5;
    activePage.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: marginX + contentW, y: cursorY },
      thickness: 0.6,
      color: rgb(inkMain[0], inkMain[1], inkMain[2]),
    });
    cursorY -= 16;

    // Banner headline
    const hSize = 22 * sizeBoost;
    const hLines = wrapTextToWidths(fonts.heading, docInput.title, hSize, () => contentW);
    for (const hl of hLines) {
      drawTextSafe(activePage, hl, {
        x: marginX,
        y: cursorY - hSize * 0.72,
        size: hSize,
        font: fonts.heading,
        color: inkMain,
        fauxBold: fonts.fauxBoldHeading,
      });
      cursorY -= hSize * 1.12;
    }

    if (docInput.subtitle) {
      cursorY -= 3;
      const dSize = 10.2 * sizeBoost;
      const dLines = wrapTextToWidths(fonts.bodyItalic, docInput.subtitle, dSize, () => contentW);
      for (const dl of dLines) {
        drawTextSafe(activePage, dl, {
          x: marginX,
          y: cursorY - dSize * 0.75,
          size: dSize,
          font: fonts.bodyItalic,
          color: inkMuted,
        });
        cursorY -= dSize * 1.28;
      }
    }

    const byLine = [docInput.author, docInput.affiliation].filter(Boolean).join(' · ');
    if (byLine) {
      cursorY -= 4;
      drawTextSafe(activePage, byLine.toUpperCase(), {
        x: marginX,
        y: cursorY - 6,
        size: 7.5,
        font: fonts.bodyBold,
        color: inkMain,
        fauxBold: fonts.fauxBoldBody,
      });
      cursorY -= 12;
    }

    activePage.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: marginX + contentW, y: cursorY },
      thickness: 0.7,
      color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
    });
    cursorY -= 12;

    if (heroImg) {
      cursorY = drawHeroImage(activePage, marginX, cursorY, contentW, 185);
    }
  } else if (tpl === 'academic-ieee' || tpl === 'academic-apa') {
    const isIeee = tpl === 'academic-ieee';
    if (isIeee && docInput.publicationName) {
      const topLabel = `${docInput.publicationName.toUpperCase()}${docInput.dateLabel ? `  ·  ${docInput.dateLabel}` : ''}`;
      const lw = measureWidth(fonts.body, topLabel, 7.2);
      drawTextSafe(activePage, topLabel, {
        x: marginX + Math.max(0, (contentW - lw) / 2),
        y: cursorY,
        size: 7.2,
        font: fonts.body,
        color: inkMuted,
      });
      cursorY -= 6;
      activePage.drawLine({
        start: { x: marginX, y: cursorY },
        end: { x: marginX + contentW, y: cursorY },
        thickness: 0.7,
        color: rgb(accent[0], accent[1], accent[2]),
      });
      cursorY -= 16;
    }

    const titleSize = (isIeee ? 17.5 : 16) * sizeBoost;
    const titleLines = wrapTextToWidths(fonts.heading, docInput.title, titleSize, () => contentW * 0.92);
    for (const tl of titleLines) {
      const tw = measureWidth(fonts.heading, tl, titleSize);
      drawTextSafe(activePage, tl, {
        x: marginX + Math.max(0, (contentW - tw) / 2),
        y: cursorY - titleSize * 0.75,
        size: titleSize,
        font: fonts.heading,
        color: inkMain,
        fauxBold: fonts.fauxBoldHeading,
      });
      cursorY -= titleSize * 1.22;
    }

    if (docInput.subtitle) {
      const sSize = 10.2 * sizeBoost;
      const sLines = wrapTextToWidths(fonts.bodyItalic, docInput.subtitle, sSize, () => contentW * 0.88);
      for (const sl of sLines) {
        const sw = measureWidth(fonts.bodyItalic, sl, sSize);
        drawTextSafe(activePage, sl, {
          x: marginX + Math.max(0, (contentW - sw) / 2),
          y: cursorY - sSize * 0.75,
          size: sSize,
          font: fonts.bodyItalic,
          color: inkMuted,
        });
        cursorY -= sSize * 1.28;
      }
    }

    cursorY -= 6;
    if (docInput.author) {
      const aw = measureWidth(fonts.bodyBold, docInput.author, 9.6 * sizeBoost);
      drawTextSafe(activePage, docInput.author, {
        x: marginX + Math.max(0, (contentW - aw) / 2),
        y: cursorY - 7,
        size: 9.6 * sizeBoost,
        font: fonts.bodyBold,
        color: inkMain,
        fauxBold: fonts.fauxBoldBody,
      });
      cursorY -= 13;
    }
    if (docInput.affiliation) {
      const afw = measureWidth(fonts.bodyItalic, docInput.affiliation, 8.2 * sizeBoost);
      drawTextSafe(activePage, docInput.affiliation, {
        x: marginX + Math.max(0, (contentW - afw) / 2),
        y: cursorY - 6,
        size: 8.2 * sizeBoost,
        font: fonts.bodyItalic,
        color: inkMuted,
      });
      cursorY -= 12;
    }
    if (!isIeee && docInput.dateLabel) {
      const dw = measureWidth(fonts.body, docInput.dateLabel, 8.2 * sizeBoost);
      drawTextSafe(activePage, docInput.dateLabel, {
        x: marginX + Math.max(0, (contentW - dw) / 2),
        y: cursorY - 6,
        size: 8.2 * sizeBoost,
        font: fonts.body,
        color: inkMuted,
      });
      cursorY -= 12;
    }

    // Full-width Abstract & Keywords Box
    if (docInput.abstract.trim()) {
      cursorY -= 8;
      const absSize = (isIeee ? 8.4 : 9.4) * sizeBoost;
      const absLead = absSize * 1.34;
      const absPad = isIeee ? 10 : 12;
      const absLines = wrapTextToWidths(
        fonts.body,
        docInput.abstract.trim(),
        absSize,
        () => contentW - absPad * 2
      );
      const kwLine =
        docInput.keywords.length > 0 ? `Keywords: ${docInput.keywords.join(', ')}` : '';
      const kwLines = kwLine
        ? wrapTextToWidths(fonts.bodyItalic, kwLine, absSize * 0.94, () => contentW - absPad * 2)
        : [];
      const boxH =
        absPad * 2 + 12 + absLines.length * absLead + (kwLines.length > 0 ? 5 + kwLines.length * absLead : 0);

      activePage.drawRectangle({
        x: marginX,
        y: cursorY - boxH,
        width: contentW,
        height: boxH,
        color: rgb(cardBg[0], cardBg[1], cardBg[2]),
        borderColor: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
        borderWidth: 0.6,
      });
      let ay = cursorY - absPad - 7;
      drawTextSafe(activePage, 'ABSTRACT', {
        x: marginX + absPad,
        y: ay,
        size: 7.4,
        font: fonts.heading,
        color: accent,
        fauxBold: fonts.fauxBoldHeading,
      });
      ay -= 11;
      for (let i = 0; i < absLines.length; i++) {
        drawJustifiedLine(activePage, absLines[i], {
          x: marginX + absPad,
          y: ay,
          maxWidth: contentW - absPad * 2,
          size: absSize,
          font: fonts.body,
          color: inkMain,
          justify: isIeee && i < absLines.length - 1,
        });
        ay -= absLead;
      }
      if (kwLines.length > 0) {
        ay -= 3;
        for (const kl of kwLines) {
          drawTextSafe(activePage, kl, {
            x: marginX + absPad,
            y: ay,
            size: absSize * 0.94,
            font: fonts.bodyItalic,
            color: inkMuted,
          });
          ay -= absLead;
        }
      }
      cursorY -= boxH + 14;
    } else {
      cursorY -= 8;
      activePage.drawLine({
        start: { x: marginX, y: cursorY },
        end: { x: marginX + contentW, y: cursorY },
        thickness: 0.7,
        color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
      });
      cursorY -= 14;
    }

    if (heroImg) {
      cursorY = drawHeroImage(activePage, marginX, cursorY, contentW, 175);
    }
  } else if (tpl === 'opinion-oped') {
    // Expressive Op-Ed header with kicker badge & double editorial rule
    if (docInput.kicker || docInput.publicationName) {
      const tag = (docInput.kicker || docInput.publicationName).toUpperCase();
      const tagW = measureWidth(fonts.heading, tag, 7.4) + 12;
      activePage.drawRectangle({
        x: marginX,
        y: cursorY - 14,
        width: tagW,
        height: 15,
        color: rgb(accentTint[0], accentTint[1], accentTint[2]),
        borderColor: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
        borderWidth: 0.6,
      });
      drawTextSafe(activePage, tag, {
        x: marginX + 6,
        y: cursorY - 9.5,
        size: 7.4,
        font: fonts.heading,
        color: accent,
        fauxBold: fonts.fauxBoldHeading,
      });
      cursorY -= 24;
    }

    const tSize = 23 * sizeBoost;
    const tLines = wrapTextToWidths(fonts.heading, docInput.title, tSize, () => contentW);
    for (const tl of tLines) {
      drawTextSafe(activePage, tl, {
        x: marginX,
        y: cursorY - tSize * 0.78,
        size: tSize,
        font: fonts.heading,
        color: inkMain,
        fauxBold: fonts.fauxBoldHeading,
      });
      cursorY -= tSize * 1.18;
    }

    if (docInput.subtitle) {
      cursorY -= 4;
      const dSize = 11.4 * sizeBoost;
      const dLines = wrapTextToWidths(fonts.bodyItalic, docInput.subtitle, dSize, () => contentW);
      for (const dl of dLines) {
        drawTextSafe(activePage, dl, {
          x: marginX,
          y: cursorY - dSize * 0.78,
          size: dSize,
          font: fonts.bodyItalic,
          color: inkMuted,
        });
        cursorY -= dSize * 1.34;
      }
    }

    cursorY -= 8;
    // Double editorial rule
    activePage.drawLine({
      start: { x: marginX, y: cursorY },
      end: { x: marginX + contentW, y: cursorY },
      thickness: 1.5,
      color: rgb(accent[0], accent[1], accent[2]),
    });
    activePage.drawLine({
      start: { x: marginX, y: cursorY - 3 },
      end: { x: marginX + contentW, y: cursorY - 3 },
      thickness: 0.5,
      color: rgb(accent[0], accent[1], accent[2]),
    });
    cursorY -= 16;

    const byStr = [docInput.author, docInput.affiliation].filter(Boolean).join(' · ');
    if (byStr) {
      drawTextSafe(activePage, byStr, {
        x: marginX,
        y: cursorY,
        size: 8.6,
        font: fonts.bodyBold,
        color: inkMain,
        fauxBold: fonts.fauxBoldBody,
      });
    }
    if (docInput.dateLabel) {
      const dw = measureWidth(fonts.body, docInput.dateLabel, 8.2);
      drawTextSafe(activePage, docInput.dateLabel, {
        x: marginX + contentW - dw,
        y: cursorY,
        size: 8.2,
        font: fonts.body,
        color: inkMuted,
      });
    }
    cursorY -= 18;

    if (heroImg) {
      cursorY = drawHeroImage(activePage, marginX, cursorY, contentW, 200);
    }
  } else {
    // Executive Report & Modern Digest Newsletter
    const isNews = tpl === 'newsletter';
    if (isNews) {
      const barH = 34;
      activePage.drawRectangle({
        x: marginX,
        y: cursorY - barH,
        width: contentW,
        height: barH,
        color: rgb(accentTint[0], accentTint[1], accentTint[2]),
        borderColor: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
        borderWidth: 0.8,
      });
      activePage.drawRectangle({
        x: marginX,
        y: cursorY - barH,
        width: 4,
        height: barH,
        color: rgb(accent[0], accent[1], accent[2]),
      });
      drawTextSafe(activePage, (docInput.publicationName || 'THE DISPATCH').toUpperCase(), {
        x: marginX + 12,
        y: cursorY - 14,
        size: 10.5,
        font: fonts.heading,
        color: accent,
        fauxBold: fonts.fauxBoldHeading,
      });
      drawTextSafe(
        activePage,
        [docInput.kicker, docInput.dateLabel].filter(Boolean).join('  ·  '),
        {
          x: marginX + 12,
          y: cursorY - 26,
          size: 7.4,
          font: fonts.body,
          color: inkMuted,
        }
      );
      cursorY -= barH + 16;
    }

    const tSize = (isNews ? 20 : 21) * sizeBoost;
    const padLeft = isNews ? 0 : 12;
    const tLines = wrapTextToWidths(fonts.heading, docInput.title, tSize, () => contentW - padLeft);
    const sSize = 10.4 * sizeBoost;
    const sLines = docInput.subtitle
      ? wrapTextToWidths(fonts.body, docInput.subtitle, sSize, () => contentW - padLeft)
      : [];
    const blockStartTop = cursorY;

    if (!isNews && (docInput.publicationName || docInput.kicker)) {
      drawTextSafe(
        activePage,
        [docInput.publicationName, docInput.kicker].filter(Boolean).join('  ·  ').toUpperCase(),
        {
          x: marginX + padLeft,
          y: cursorY - 7,
          size: 7.5,
          font: fonts.heading,
          color: accent,
          fauxBold: fonts.fauxBoldHeading,
        }
      );
      cursorY -= 16;
    }

    for (const tl of tLines) {
      drawTextSafe(activePage, tl, {
        x: marginX + padLeft,
        y: cursorY - tSize * 0.76,
        size: tSize,
        font: fonts.heading,
        color: inkMain,
        fauxBold: fonts.fauxBoldHeading,
      });
      cursorY -= tSize * 1.18;
    }
    if (sLines.length > 0) {
      cursorY -= 3;
      for (const sl of sLines) {
        drawTextSafe(activePage, sl, {
          x: marginX + padLeft,
          y: cursorY - sSize * 0.76,
          size: sSize,
          font: fonts.body,
          color: inkMuted,
        });
        cursorY -= sSize * 1.3;
      }
    }
    const metaLine = [docInput.author, docInput.affiliation, docInput.dateLabel]
      .filter(Boolean)
      .join('  ·  ');
    if (metaLine) {
      cursorY -= 4;
      drawTextSafe(activePage, metaLine, {
        x: marginX + padLeft,
        y: cursorY - 6,
        size: 8,
        font: fonts.body,
        color: inkMuted,
      });
      cursorY -= 12;
    }

    if (!isNews) {
      activePage.drawRectangle({
        x: marginX,
        y: cursorY + 2,
        width: 3.5,
        height: Math.max(24, blockStartTop - cursorY - 2),
        color: rgb(accent[0], accent[1], accent[2]),
      });
    }

    cursorY -= 12;

    if (docInput.abstract.trim()) {
      const absSize = 9.2 * sizeBoost;
      const absLead = absSize * 1.38;
      const pad = 11;
      const absLines = wrapTextToWidths(
        fonts.body,
        docInput.abstract.trim(),
        absSize,
        () => contentW - pad * 2
      );
      const boxH = pad * 2 + 12 + absLines.length * absLead;
      activePage.drawRectangle({
        x: marginX,
        y: cursorY - boxH,
        width: contentW,
        height: boxH,
        color: rgb(accentTint[0], accentTint[1], accentTint[2]),
        borderColor: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
        borderWidth: 0.7,
      });
      let ay = cursorY - pad - 7;
      drawTextSafe(activePage, isNews ? 'IN THIS ISSUE' : 'EXECUTIVE SUMMARY', {
        x: marginX + pad,
        y: ay,
        size: 7.4,
        font: fonts.heading,
        color: accent,
        fauxBold: fonts.fauxBoldHeading,
      });
      ay -= 12;
      for (const al of absLines) {
        drawTextSafe(activePage, al, {
          x: marginX + pad,
          y: ay,
          size: absSize,
          font: fonts.body,
          color: inkMain,
        });
        ay -= absLead;
      }
      cursorY -= boxH + 14;
    }

    if (heroImg) {
      cursorY = drawHeroImage(activePage, marginX, cursorY, contentW, 185);
    }
  }

  /* --------------------------------------------------------------------------
   * Multi-Column Flow Cursor Manager
   * ------------------------------------------------------------------------ */
  const hasCtaFooter = Boolean(
    (tpl === 'promo-flyer' || tpl === 'newsletter' || tpl === 'exec-report') &&
      (docInput.ctaLabel.trim() || docInput.ctaUrl.trim())
  );
  const effectiveBottom = marginBottom + (tpl === 'promo-flyer' && hasCtaFooter ? 48 : 0);

  let colIndex = 0;
  let colTopY = Math.max(effectiveBottom + 120, cursorY);
  let colY = colTopY;
  columnTopByPage.push(colTopY);

  const colX = (c: number) => marginX + c * (colW + gutterW);

  const advanceColumn = () => {
    if (colIndex + 1 < colCount) {
      colIndex += 1;
      colY = colTopY;
      return;
    }
    activePage = pdfDoc.addPage([pageW, pageH]);
    pages.push(activePage);
    colIndex = 0;
    colTopY = pageH - marginTop;
    colY = colTopY;
    columnTopByPage.push(colTopY);
  };

  const ensureSpace = (neededHeight: number) => {
    if (colY - neededHeight < effectiveBottom) {
      advanceColumn();
    }
  };

  // Optional prominent pull-quote injection mid-article when explicitly set & not already a quote block
  const hasInlineQuoteBlock = docInput.blocks.some((b) => b.kind === 'quote');
  const flowBlocks: EditorialBlock[] = [...docInput.blocks];
  if (
    docInput.pullQuote.trim() &&
    !hasInlineQuoteBlock &&
    (tpl === 'opinion-oped' || tpl === 'magazine-feature' || tpl === 'news-broadsheet')
  ) {
    const paraIndices = flowBlocks
      .map((b, i) => (b.kind === 'paragraph' ? i : -1))
      .filter((i) => i >= 0);
    const insertAt = paraIndices.length >= 2 ? paraIndices[1] + 1 : flowBlocks.length;
    flowBlocks.splice(insertAt, 0, { kind: 'quote', text: docInput.pullQuote.trim() });
  }

  const bodySize = Math.max(7.5, Math.min(13.5, style.bodyFontSizePt * (isA5 ? 0.88 : 1)));
  const bodyLead = bodySize * Math.max(1.18, Math.min(1.9, style.lineHeight));
  const paraGap = bodySize * (tpl === 'news-broadsheet' ? 0.48 : 0.68);

  let sectionCounter = 0;
  let dropCapApplied = false;

  for (let bIdx = 0; bIdx < flowBlocks.length; bIdx++) {
    const blk = flowBlocks[bIdx];

    if (blk.kind === 'divider') {
      ensureSpace(18);
      colY -= 7;
      const cx = colX(colIndex) + colW / 2;
      if (tpl === 'opinion-oped') {
        const dotText = '•   •   •';
        const dw = measureWidth(fonts.body, dotText, 9);
        drawTextSafe(activePage, dotText, {
          x: cx - dw / 2,
          y: colY - 5,
          size: 9,
          font: fonts.body,
          color: accent,
        });
      } else {
        activePage.drawLine({
          start: { x: colX(colIndex) + colW * 0.25, y: colY - 2 },
          end: { x: colX(colIndex) + colW * 0.75, y: colY - 2 },
          thickness: 0.6,
          color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
        });
      }
      colY -= 12;
      continue;
    }

    if (blk.kind === 'heading') {
      const isRefs = /^(references|bibliography|kaynakça|quellen)$/i.test(blk.text.trim());
      let label = blk.text;
      if (style.numberSections && blk.level <= 2 && !isRefs) {
        sectionCounter += 1;
        const alreadyNumbered = /^(?:[IVX]+\.|\d+\.)\s/.test(label);
        if (!alreadyNumbered) {
          label =
            tpl === 'academic-ieee'
              ? `${toRomanNumeral(sectionCounter)}. ${label.toUpperCase()}`
              : `${sectionCounter}. ${label}`;
        } else if (tpl === 'academic-ieee') {
          label = label.toUpperCase();
        }
      } else if (tpl === 'academic-ieee' && blk.level <= 2) {
        label = label.toUpperCase();
      }

      const hSize =
        blk.level === 3
          ? bodySize * 1.08
          : tpl === 'academic-ieee'
            ? bodySize * 1.12
            : tpl === 'news-broadsheet'
              ? bodySize * 1.24
              : bodySize * 1.32;
      const hLead = hSize * 1.24;
      const hLines = wrapTextToWidths(fonts.heading, label, hSize, () => colW);
      // Keep-with-next protection: ensure heading + at least 2 body lines fit in this column!
      const needed = 10 + hLines.length * hLead + bodyLead * 2.1;
      if (colY < colTopY - 2) {
        ensureSpace(needed);
      }
      if (colY < colTopY - 2) {
        colY -= blk.level === 3 ? 6 : 10;
      }

      for (const hl of hLines) {
        const tx =
          tpl === 'academic-ieee' && blk.level <= 2
            ? colX(colIndex) + Math.max(0, (colW - measureWidth(fonts.heading, hl, hSize)) / 2)
            : colX(colIndex);
        drawTextSafe(activePage, hl, {
          x: tx,
          y: colY - hSize * 0.8,
          size: hSize,
          font: fonts.heading,
          color: tpl === 'academic-ieee' || tpl === 'news-broadsheet' ? inkMain : accent,
          fauxBold: fonts.fauxBoldHeading,
        });
        colY -= hLead;
      }

      if (tpl === 'promo-flyer' || tpl === 'magazine-feature' || tpl === 'exec-report') {
        activePage.drawLine({
          start: { x: colX(colIndex), y: colY + 1 },
          end: { x: colX(colIndex) + Math.min(colW, 28), y: colY + 1 },
          thickness: 1.5,
          color: rgb(accent[0], accent[1], accent[2]),
        });
        colY -= 4;
      } else if (tpl === 'news-broadsheet') {
        activePage.drawLine({
          start: { x: colX(colIndex), y: colY + 1 },
          end: { x: colX(colIndex) + colW, y: colY + 1 },
          thickness: 0.5,
          color: rgb(inkMain[0], inkMain[1], inkMain[2]),
        });
        colY -= 3;
      } else {
        colY -= 2;
      }
      continue;
    }

    if (blk.kind === 'quote') {
      const qSize = bodySize * (tpl === 'opinion-oped' ? 1.2 : 1.08);
      const qLead = qSize * 1.34;
      const padX = 11;
      const padY = 8;
      const qLines = wrapTextToWidths(
        fonts.headingItalic,
        `“${blk.text.replace(/^["“]|["”]$/g, '')}”`,
        qSize,
        () => colW - padX * 2
      );
      const boxH = padY * 2 + qLines.length * qLead;
      ensureSpace(boxH + 10);
      colY -= 4;
      activePage.drawRectangle({
        x: colX(colIndex),
        y: colY - boxH,
        width: colW,
        height: boxH,
        color: rgb(accentTint[0], accentTint[1], accentTint[2]),
      });
      activePage.drawRectangle({
        x: colX(colIndex),
        y: colY - boxH,
        width: 3,
        height: boxH,
        color: rgb(accent[0], accent[1], accent[2]),
      });
      let qy = colY - padY - qSize * 0.8;
      for (const ql of qLines) {
        drawTextSafe(activePage, ql, {
          x: colX(colIndex) + padX,
          y: qy,
          size: qSize,
          font: fonts.headingItalic,
          color: accent,
        });
        qy -= qLead;
      }
      colY -= boxH + 8;
      continue;
    }

    if (blk.kind === 'callout') {
      const cSize = bodySize * 0.94;
      const cLead = cSize * 1.34;
      const pad = 9;
      const cLines = wrapTextToWidths(fonts.body, blk.text, cSize, () => colW - pad * 2);
      const titleH = blk.title ? 12 : 0;
      const boxH = pad * 2 + titleH + cLines.length * cLead;
      ensureSpace(boxH + 8);
      colY -= 3;
      activePage.drawRectangle({
        x: colX(colIndex),
        y: colY - boxH,
        width: colW,
        height: boxH,
        color: rgb(cardBg[0], cardBg[1], cardBg[2]),
        borderColor: rgb(accentSoftBorder[0], accentSoftBorder[1], accentSoftBorder[2]),
        borderWidth: 0.75,
      });
      let cy = colY - pad;
      if (blk.title) {
        cy -= 7.5;
        drawTextSafe(activePage, blk.title.toUpperCase(), {
          x: colX(colIndex) + pad,
          y: cy,
          size: 7.4,
          font: fonts.heading,
          color: accent,
          fauxBold: fonts.fauxBoldHeading,
        });
        cy -= 11;
      } else {
        cy -= cSize * 0.8;
      }
      for (const cl of cLines) {
        drawTextSafe(activePage, cl, {
          x: colX(colIndex) + pad,
          y: cy,
          size: cSize,
          font: fonts.body,
          color: inkMain,
        });
        cy -= cLead;
      }
      colY -= boxH + 8;
      continue;
    }

    if (blk.kind === 'bullets' || blk.kind === 'numbered') {
      const indent = 12;
      for (let i = 0; i < blk.items.length; i++) {
        const marker = blk.kind === 'bullets' ? '•' : `${i + 1}.`;
        const itemLines = wrapTextToWidths(
          fonts.body,
          blk.items[i],
          bodySize,
          () => colW - indent
        );
        for (let l = 0; l < itemLines.length; l++) {
          ensureSpace(bodyLead);
          const baseline = colY - bodySize * 0.82;
          if (l === 0) {
            drawTextSafe(activePage, marker, {
              x: colX(colIndex) + 1,
              y: baseline,
              size: bodySize,
              font: fonts.bodyBold,
              color: accent,
              fauxBold: fonts.fauxBoldBody,
            });
          }
          drawJustifiedLine(activePage, itemLines[l], {
            x: colX(colIndex) + indent,
            y: baseline,
            maxWidth: colW - indent,
            size: bodySize,
            font: fonts.body,
            color: inkMain,
            justify: style.justified && l < itemLines.length - 1,
          });
          colY -= bodyLead;
        }
        colY -= bodySize * 0.25;
      }
      colY -= paraGap * 0.6;
      continue;
    }

    if (blk.kind === 'reference') {
      const refSize = Math.max(7.2, bodySize * 0.88);
      const refLead = refSize * 1.28;
      const hang = 18;
      const refLines = wrapTextToWidths(fonts.body, blk.text, refSize, () => colW - hang);
      for (let l = 0; l < refLines.length; l++) {
        ensureSpace(refLead);
        const baseline = colY - refSize * 0.82;
        if (l === 0) {
          drawTextSafe(activePage, `[${blk.index}]`, {
            x: colX(colIndex),
            y: baseline,
            size: refSize,
            font: fonts.bodyBold,
            color: inkMuted,
            fauxBold: fonts.fauxBoldBody,
          });
        }
        drawTextSafe(activePage, refLines[l], {
          x: colX(colIndex) + hang,
          y: baseline,
          size: refSize,
          font: fonts.body,
          color: inkMain,
        });
        colY -= refLead;
      }
      colY -= 2.6;
      continue;
    }

    // Standard Paragraph (with optional 3-line Drop Cap on opening paragraph in column 1!)
    const useDropCap =
      style.dropCap &&
      !dropCapApplied &&
      pages.length === 1 &&
      colIndex === 0 &&
      blk.text.length >= 65 &&
      /^[\p{L}]/u.test(blk.text);

    if (useDropCap) {
      dropCapApplied = true;
      const firstChar = Array.from(blk.text)[0];
      const remainder = blk.text.slice(firstChar.length).trimStart();
      const dropLines = 3;
      const capSize = bodyLead * dropLines * 0.94;
      const capW = measureWidth(fonts.heading, firstChar.toUpperCase(), capSize) + 5;

      ensureSpace(bodyLead * 3.2);
      const capTopY = colY;
      const capBaseline = capTopY - bodyLead * (dropLines - 0.32);
      drawTextSafe(activePage, firstChar.toUpperCase(), {
        x: colX(colIndex),
        y: capBaseline,
        size: capSize,
        font: fonts.heading,
        color: accent,
        fauxBold: fonts.fauxBoldHeading,
      });

      const pLines = wrapTextToWidths(fonts.body, remainder, bodySize, (li) =>
        li < dropLines ? Math.max(36, colW - capW) : colW
      );
      for (let l = 0; l < pLines.length; l++) {
        if (l >= dropLines) ensureSpace(bodyLead);
        const xOff = l < dropLines ? capW : 0;
        const maxW = l < dropLines ? colW - capW : colW;
        drawJustifiedLine(activePage, pLines[l], {
          x: colX(colIndex) + xOff,
          y: colY - bodySize * 0.82,
          maxWidth: maxW,
          size: bodySize,
          font: fonts.body,
          color: inkMain,
          justify: style.justified && l < pLines.length - 1,
        });
        colY -= bodyLead;
      }
      if (pLines.length < dropLines) {
        colY -= (dropLines - pLines.length) * bodyLead;
      }
      colY -= paraGap;
    } else {
      const pLines = wrapTextToWidths(fonts.body, blk.text, bodySize, () => colW);
      for (let l = 0; l < pLines.length; l++) {
        ensureSpace(bodyLead);
        drawJustifiedLine(activePage, pLines[l], {
          x: colX(colIndex),
          y: colY - bodySize * 0.82,
          maxWidth: colW,
          size: bodySize,
          font: fonts.body,
          color: inkMain,
          justify: style.justified && l < pLines.length - 1,
        });
        colY -= bodyLead;
      }
      // Subtle Op-Ed end mark on final paragraph
      if (tpl === 'opinion-oped' && bIdx === flowBlocks.length - 1) {
        const lastLine = pLines[pLines.length - 1] || '';
        const endX = colX(colIndex) + measureWidth(fonts.body, lastLine, bodySize) + 5;
        if (endX + 6 <= colX(colIndex) + colW) {
          activePage.drawRectangle({
            x: endX,
            y: colY + bodyLead - bodySize * 0.78,
            width: 5,
            height: 5,
            color: rgb(accent[0], accent[1], accent[2]),
          });
        }
      }
      colY -= paraGap;
    }
  }

  /* --------------------------------------------------------------------------
   * Flyer / Newsletter / Report Call-to-Action Footer Band (Last Page)
   * ------------------------------------------------------------------------ */
  if (hasCtaFooter) {
    const lastPage = pages[pages.length - 1];
    const ctaH = 38;
    const ctaY = tpl === 'promo-flyer' ? 22 : marginBottom + 4;
    if (tpl === 'promo-flyer' || colY - ctaH > ctaY + 6) {
      lastPage.drawRectangle({
        x: marginX,
        y: ctaY,
        width: contentW,
        height: ctaH,
        color: rgb(accent[0], accent[1], accent[2]),
      });
      if (docInput.ctaLabel.trim()) {
        drawTextSafe(lastPage, docInput.ctaLabel.trim(), {
          x: marginX + 14,
          y: ctaY + (docInput.ctaUrl.trim() ? 20 : 14),
          size: 10.5 * sizeBoost,
          font: fonts.heading,
          color: white,
          fauxBold: fonts.fauxBoldHeading,
        });
      }
      if (docInput.ctaUrl.trim()) {
        drawTextSafe(lastPage, docInput.ctaUrl.trim(), {
          x: marginX + 14,
          y: ctaY + 8,
          size: 8.2 * sizeBoost,
          font: fonts.body,
          color: mixWithWhite(accent, 0.85),
        });
      }
    }
  }

  /* --------------------------------------------------------------------------
   * Vertical Column Rules + Running Headers & Footers across All Pages
   * ------------------------------------------------------------------------ */
  const totalPages = pages.length;
  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    const p = pages[pIdx];
    const topY = columnTopByPage[pIdx] ?? pageH - marginTop;

    if (style.columnRules && colCount >= 2) {
      for (let c = 0; c < colCount - 1; c++) {
        const rx = marginX + (c + 1) * colW + c * gutterW + gutterW / 2;
        p.drawLine({
          start: { x: rx, y: effectiveBottom + 6 },
          end: { x: rx, y: topY - 2 },
          thickness: 0.45,
          color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
        });
      }
    }

    if (style.runningHeaderFooter) {
      // Running header on pages 2+ (or page 1 for APA)
      if (pIdx > 0 || tpl === 'academic-apa') {
        const hdrLeft = (docInput.publicationName || docInput.title).slice(0, 56).toUpperCase();
        drawTextSafe(p, hdrLeft, {
          x: marginX,
          y: pageH - marginTop + 18,
          size: 7.2,
          font: fonts.body,
          color: inkMuted,
        });
        if (tpl === 'academic-apa') {
          const pn = String(pIdx + 1);
          drawTextSafe(p, pn, {
            x: marginX + contentW - measureWidth(fonts.body, pn, 7.6),
            y: pageH - marginTop + 18,
            size: 7.6,
            font: fonts.body,
            color: inkMuted,
          });
        } else if (docInput.title) {
          const shortTitle = docInput.title.length > 42 ? `${docInput.title.slice(0, 39)}…` : docInput.title;
          drawTextSafe(p, shortTitle, {
            x: marginX + contentW - measureWidth(fonts.bodyItalic, shortTitle, 7.2),
            y: pageH - marginTop + 18,
            size: 7.2,
            font: fonts.bodyItalic,
            color: inkMuted,
          });
        }
        p.drawLine({
          start: { x: marginX, y: pageH - marginTop + 12 },
          end: { x: marginX + contentW, y: pageH - marginTop + 12 },
          thickness: 0.45,
          color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
        });
      }

      // Running footer
      const fy = 22 * marginScale;
      p.drawLine({
        start: { x: marginX, y: fy + 11 },
        end: { x: marginX + contentW, y: fy + 11 },
        thickness: 0.45,
        color: rgb(ruleGray[0], ruleGray[1], ruleGray[2]),
      });
      const leftFoot =
        tpl === 'exec-report'
          ? docInput.publicationName || docInput.author || 'pullMyDesk'
          : [docInput.publicationName, docInput.dateLabel].filter(Boolean).join(' · ').slice(0, 62);
      if (leftFoot) {
        drawTextSafe(p, leftFoot, {
          x: marginX,
          y: fy,
          size: 7.2,
          font: fonts.body,
          color: inkMuted,
        });
      }
      const rightFoot =
        tpl === 'exec-report' ? `Page ${pIdx + 1} of ${totalPages}` : `${pIdx + 1} / ${totalPages}`;
      const rfw = measureWidth(fonts.bodyBold, rightFoot, 7.4);
      drawTextSafe(p, rightFoot, {
        x: marginX + contentW - rfw,
        y: fy,
        size: 7.4,
        font: fonts.bodyBold,
        color: inkMuted,
        fauxBold: fonts.fauxBoldBody,
      });
    }
  }

  const bytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    bytes,
    pageCount: totalPages,
    wordCount: countWordsInDoc(docInput),
    usedUnicodeFont: fonts.usedUnicodeFont,
    templateId: style.templateId,
    suggestedFileName: `${sanitizeFilenameSlug(docInput.title)}-${style.templateId}.pdf`,
  };
}
