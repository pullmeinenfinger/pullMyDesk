import { PDFDocument, StandardFonts } from 'pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import type { SavedSignature } from '../../types/pdf';
import {
  decryptVaultPayload,
  disableMasterPassphraseMode,
  enableMasterPassphraseMode,
  encryptVaultPayload,
  getVaultEncryptionStatus,
  isEncryptedVaultEnvelope,
  lockVaultSession,
  resetVaultLockForTests,
  unlockVaultWithMasterPassphrase,
  VaultLockedError,
} from '../encryptedStorageVault';
import {
  exportCertificatePkcs12Bundle,
  finalizeExternalCmsSignature,
  generateGovernmentSandboxChain,
  importPkcs12CertificateBundle,
  importTrustedRootCaBytes,
  prepareExternalPdfSigningSession,
  signPdfWithCertificate,
  verifyPdfDigitalSignatures,
} from '../digitalSignatureEngine';
import { buildPkcs12Bundle } from '../pkcs12Parser';
import {
  buildSignatureBindingCaption,
  computeDocumentBindingHash,
  createPresetAntiCopyConfig,
  decodeForensicWatermarkFromRgba,
  encodeForensicWatermarkIntoRgba,
} from '../signatureWatermarkEngine';

async function buildSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Official Government Filing — LocalPDF Studio Cryptographic Test', {
    x: 48,
    y: 760,
    size: 14,
    font,
  });
  return doc.save({ useObjectStreams: false });
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

afterEach(() => {
  resetVaultLockForTests();
});

describe('AES-256-GCM Encrypted-at-Rest Signature Vault & Master Passphrase Lock', () => {
  it('encrypts visual signatures at rest with AES-256-GCM so zero plaintext appears in stored JSON', async () => {
    const sampleSigs: SavedSignature[] = [
      {
        id: 'sig-1',
        name: 'Executive Ink Signature',
        kind: 'draw',
        inkColor: '#0f172a',
        dataUrl: 'data:image/png;base64,SENSITIVE_SIGNATURE_PIXELS_12345',
        aspectRatio: 2.5,
        createdAt: Date.now(),
      },
    ];

    const envelope = await encryptVaultPayload(sampleSigs);
    expect(isEncryptedVaultEnvelope(envelope)).toBe(true);
    expect(envelope.cipher).toBe('AES-256-GCM');
    expect(envelope.keyMode).toBe('device-key');

    const rawStored = JSON.stringify(envelope);
    expect(rawStored).not.toContain('SENSITIVE_SIGNATURE_PIXELS_12345');
    expect(rawStored).not.toContain('Executive Ink Signature');

    const { data, wasLegacyPlaintext } = await decryptVaultPayload<SavedSignature[]>(rawStored);
    expect(wasLegacyPlaintext).toBe(false);
    expect(data).toHaveLength(1);
    expect(data[0].dataUrl).toBe(sampleSigs[0].dataUrl);
  });

  it('enforces PBKDF2-SHA256 (210K) Master Passphrase lock, rejects wrong passphrases, and unlocks cleanly', async () => {
    await enableMasterPassphraseMode('StrongGovPass#2026');
    expect(getVaultEncryptionStatus().mode).toBe('passphrase-unlocked');

    const secretPayload = { privateKeyMarker: 'SUPER_SECRET_PKCS8_KEY_MATERIAL' };
    const env = await encryptVaultPayload(secretPayload);
    expect(env.keyMode).toBe('passphrase');
    expect(env.kdf).toBe('PBKDF2-SHA256-210K');
    expect(JSON.stringify(env)).not.toContain('SUPER_SECRET_PKCS8_KEY_MATERIAL');

    // Lock vault -> reading MUST fail with VaultLockedError
    lockVaultSession();
    expect(getVaultEncryptionStatus().isLocked).toBe(true);
    await expect(decryptVaultPayload(env)).rejects.toThrow(VaultLockedError);

    // Wrong passphrase -> rejected
    await expect(unlockVaultWithMasterPassphrase('WrongPassphrase!')).rejects.toThrow(/Incorrect/i);

    // Correct passphrase -> unlocks & decrypts exact payload
    await unlockVaultWithMasterPassphrase('StrongGovPass#2026');
    expect(getVaultEncryptionStatus().isLocked).toBe(false);
    const decrypted = await decryptVaultPayload<typeof secretPayload>(env);
    expect(decrypted.data.privateKeyMarker).toBe('SUPER_SECRET_PKCS8_KEY_MATERIAL');

    // Switch cleanly back to Device Key mode
    await disableMasterPassphraseMode('StrongGovPass#2026');
    expect(getVaultEncryptionStatus().mode).toBe('device-key');
  });

  it('transparently flags legacy plaintext vault JSON for automatic AES-256-GCM migration', async () => {
    const legacyJson = JSON.stringify([{ id: 'old-1', name: 'Legacy', dataUrl: 'data:image/png;base64,AAA', aspectRatio: 2, createdAt: 1 }]);
    const { data, wasLegacyPlaintext } = await decryptVaultPayload<SavedSignature[]>(legacyJson);
    expect(wasLegacyPlaintext).toBe(true);
    expect(data[0].id).toBe('old-1');
  });
});

describe('Government / eIDAS QES Signing, RFC 7292 .p12/.pfx, Trusted Root CAs & Smart-Card .p7s', () => {
  it('round-trips password-encrypted RFC 7292 .p12 (PBES2 AES-256-CBC & Legacy 3DES-CBC) with full CA chain', async () => {
    const { leafCert, rootCaEntry } = await generateGovernmentSandboxChain({
      preset: 'de-eidas-qes',
      signerCommonName: 'Dr. Clara Schmidt',
      signerEmail: 'clara@bund-sandbox.de',
    });

    // 1. Modern PBES2 AES-256-CBC .p12
    const modernP12 = await exportCertificatePkcs12Bundle(leafCert, 'ElsterPass2026!');
    await expect(importPkcs12CertificateBundle(modernP12, 'WrongPwd')).rejects.toThrow();

    const importedModern = await importPkcs12CertificateBundle(modernP12, 'ElsterPass2026!');
    expect(importedModern.commonName).toBe('Dr. Clara Schmidt');
    expect(importedModern.keyAlgorithm).toBe('ECDSA-P256');
    expect(importedModern.caChainDerBase64).toHaveLength(1);
    expect(importedModern.qcStatements?.hasQcCompliance).toBe(true);
    expect(importedModern.qcStatements?.hasQcSscd).toBe(true);
    expect(importedModern.qcStatements?.qcType).toBe('qes');

    // 2. Legacy PKCS#12 PBE 3DES-CBC .pfx (common in Windows CryptoAPI & tax/gov portals)
    const legacyPfx = await buildPkcs12Bundle({
      leafCertDer: base64ToBytes(leafCert.certDerBase64),
      caChainDer: [base64ToBytes(rootCaEntry.certDerBase64)],
      pkcs8PrivateKeyDer: base64ToBytes(leafCert.pkcs8PrivateKeyBase64),
      password: 'LegacyGovPfx#99',
      useLegacy3DesForCompat: true,
    });
    const importedLegacy = await importPkcs12CertificateBundle(legacyPfx, 'LegacyGovPfx#99');
    expect(importedLegacy.commonName).toBe('Dr. Clara Schmidt');
    expect(importedLegacy.keyAlgorithm).toBe('ECDSA-P256');
    expect(importedLegacy.caChainDerBase64).toHaveLength(1);
  });

  it('signs & verifies DE eIDAS QES (ECDSA P-256) and TR 5070 e-İmza (RSA-2048) ETSI PAdES-B PDFs against Trusted Gov Root CAs', async () => {
    const pdfBytes = await buildSamplePdf();

    // Test A: Germany / EU eIDAS QES (ECDSA P-256) + ETSI.CAdES.detached + signingCertificateV2
    const deChain = await generateGovernmentSandboxChain({
      preset: 'de-eidas-qes',
      signerCommonName: 'Dr. Lukas Weber',
    });
    const signedDePdf = await signPdfWithCertificate(pdfBytes, deChain.leafCert, {
      pageIndex: 0,
      xPercent: 54,
      yPercent: 82,
      widthPercent: 40,
      heightPercent: 12,
      reason: 'eIDAS Qualified Filing',
      location: 'Berlin, DE',
      contactInfo: 'lukas@example.de',
      visibleSeal: true,
      signatureProfile: 'pades-b',
      visualSealStyle: 'government',
    });

    // Import Root CA DER as if uploaded from a .cer file
    const importedDeRoots = await importTrustedRootCaBytes(
      base64ToBytes(deChain.rootCaEntry.certDerBase64),
      { regionCode: 'DE', authorityCategory: 'eidas-qtsp' }
    );
    const deResults = await verifyPdfDigitalSignatures(signedDePdf, importedDeRoots);
    expect(deResults).toHaveLength(1);
    expect(deResults[0].verificationStatus).toBe('valid');
    expect(deResults[0].subFilter).toBe('ETSI.CAdES.detached');
    expect(deResults[0].padesLevel).toBe('PAdES-B-B');
    expect(deResults[0].hasSigningCertificateV2).toBe(true);
    expect(deResults[0].documentDigestMatches).toBe(true);
    expect(deResults[0].cryptographicSignatureValid).toBe(true);
    expect(deResults[0].chainVerified).toBe(true);
    expect(deResults[0].certificateChainCount).toBe(2);
    expect(deResults[0].trustStatus).toBe('qes-qualified');
    expect(deResults[0].certificate?.qcStatements?.hasQcCompliance).toBe(true);
    expect(deResults[0].certificate?.qcStatements?.hasQcSscd).toBe(true);

    // Tamper 1 byte in signedDePdf -> MUST detect tampering!
    const tampered = new Uint8Array(signedDePdf);
    tampered[25] ^= 0x01;
    const tamperedRes = await verifyPdfDigitalSignatures(tampered, importedDeRoots);
    expect(tamperedRes[0].verificationStatus).toBe('tampered');
    expect(tamperedRes[0].documentDigestMatches).toBe(false);

    // Test B: Türkiye 5070 e-İmza (RSA-2048) + PAdES-B + Trusted Root CA
    const trChain = await generateGovernmentSandboxChain({
      preset: 'tr-eimza-5070',
      signerCommonName: 'Ayse Yilmaz',
    });
    const signedTrPdf = await signPdfWithCertificate(pdfBytes, trChain.leafCert, {
      pageIndex: 0,
      xPercent: 54,
      yPercent: 82,
      widthPercent: 40,
      heightPercent: 12,
      reason: '5070 Sayili Kanun e-Imza',
      location: 'Ankara, TR',
      contactInfo: 'ayse@example.tr',
      visibleSeal: true,
      signatureProfile: 'pades-b',
      visualSealStyle: 'government',
    });
    const trResults = await verifyPdfDigitalSignatures(signedTrPdf, [trChain.rootCaEntry]);
    expect(trResults).toHaveLength(1);
    expect(trResults[0].verificationStatus).toBe('valid');
    expect(trResults[0].trustStatus).toBe('qes-qualified');
    expect(trResults[0].governmentAuthorityHint).toMatch(/TR|e-İmza|Kamu SM|eIDAS/i);
  });

  it('supports Two-Step Hardware Smart-Card / USB e-İmza Detached CMS (.p7s) preparation & injection', async () => {
    const pdfBytes = await buildSamplePdf();
    const session = await prepareExternalPdfSigningSession(pdfBytes, {
      pageIndex: 0,
      xPercent: 54,
      yPercent: 82,
      widthPercent: 40,
      heightPercent: 12,
      reason: 'USB Token QES Signing',
      location: 'Istanbul, TR',
      contactInfo: '',
      visibleSeal: true,
      signatureProfile: 'pades-b',
      signerLabel: 'Hardware Token Holder',
      authorityLabel: 'TÜBİTAK Kamu SM AKİS',
    });

    expect(session.subFilter).toBe('ETSI.CAdES.detached');
    expect(session.sha256DigestHex).toMatch(/^[0-9A-F]{64}$/);
    expect(session.sha384DigestHex).toMatch(/^[0-9A-F]{96}$/);
    expect(session.signedRangeBytes.byteLength).toBe(session.byteRange[1] + session.byteRange[3]);

    // Simulate external smart card producing a real detached CMS SignedData over session.signedRangeBytes
    // by signing a PDF and extracting its exact DER CMS payload, then verifying rejection on invalid CMS
    await expect(
      Promise.resolve().then(() => finalizeExternalCmsSignature(session, new Uint8Array([0x01, 0x02])))
    ).rejects.toThrow();

    // Generate a valid detached CMS structure matching our exact prepared session by signing a matching payload
    const trChain = await generateGovernmentSandboxChain({
      preset: 'tr-eimza-5070',
      signerCommonName: 'Hardware Cardholder',
    });
    const helperSigned = await signPdfWithCertificate(pdfBytes, trChain.leafCert, {
      pageIndex: 0,
      xPercent: 54,
      yPercent: 82,
      widthPercent: 40,
      heightPercent: 12,
      reason: 'USB Token QES Signing',
      location: 'Istanbul, TR',
      contactInfo: '',
      visibleSeal: true,
      signatureProfile: 'pades-b',
    });
    // Extract raw CMS hex from helperSigned to verify finalizeExternalCmsSignature injects clean DER into /Contents
    const helperText = new TextDecoder('latin1').decode(helperSigned);
    const hexMatch = helperText.match(/\/Contents\s*<([0-9A-Fa-f]+)>/);
    expect(hexMatch).not.toBeNull();
    const cleanHex = hexMatch![1].replace(/0+$/, '');
    const paddedEvenHex = cleanHex.length % 2 === 1 ? `${cleanHex}0` : cleanHex;
    const injectedPdf = finalizeExternalCmsSignature(session, paddedEvenHex);
    expect(injectedPdf.byteLength).toBe(session.preparedPdfBytes.byteLength);
    // Injected PDF must parse as valid ASN.1 CMS (and flag digest mismatch because helperSigned had different ByteRange!)
    const check = await verifyPdfDigitalSignatures(injectedPdf, [trChain.rootCaEntry]);
    expect(check).toHaveLength(1);
    expect(check[0].asn1Parsed).toBe(true);
    expect(check[0].cryptographicSignatureValid).toBe(true);
    expect(check[0].documentDigestMatches).toBe(false); // proves anti-replay ByteRange binding!
  });
});

describe('Anti-Copy Handwritten Signature Watermark & Invisible Forensic Stego Verifier', () => {
  it('binds signatures deterministically to PDF SHA-256 hash and builds document-locked captions', async () => {
    const pdfA = await buildSamplePdf();
    const pdfB = new Uint8Array(pdfA);
    pdfB[pdfB.length - 1] ^= 0x55;

    const hashA = await computeDocumentBindingHash(pdfA);
    const hashB = await computeDocumentBindingHash(pdfB);
    expect(hashA).toMatch(/^[0-9A-F]{8}$/);
    expect(hashB).toMatch(/^[0-9A-F]{8}$/);
    expect(hashA).not.toBe(hashB);

    const cfg = createPresetAntiCopyConfig('forensic-shield', {
      purposeNote: 'Rental Lease Only — Not for Reuse',
    });
    expect(cfg.inkKnockoutInterlock).toBe(true);
    expect(cfg.invisibleForensicTag).toBe(true);
    expect(cfg.fuseIntoPageRasterOnFlatten).toBe(true);

    const caption = buildSignatureBindingCaption({
      config: cfg,
      fileName: 'Apartment-Lease-2026.pdf',
      docHashHex: hashA,
      dateIso: '2026-12-04',
    });
    expect(caption).toContain('RENTAL LEASE ONLY');
    expect(caption).toContain('ONLY FOR: Apartment-Lease-2026');
    expect(caption).toContain(`DOC#${hashA}`);
    expect(caption).toContain('2026-12-04');
  });

  it('encodes & decodes CRC-32 verified invisible forensic LSB watermarks strictly on alpha=255 pixels and detects corruption', () => {
    // Simulated 240x40 RGBA buffer with mixed transparent (alpha=0/120) and opaque (alpha=255) pixels
    const rgba = new Uint8ClampedArray(240 * 40 * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      const px = i / 4;
      rgba[i] = 240;
      rgba[i + 1] = 238;
      rgba[i + 2] = 248;
      // Top half semi-transparent (must be skipped!), bottom half opaque alpha=255 carrier
      rgba[i + 3] = px < 240 * 15 ? 120 : 255;
    }

    const encoded = encodeForensicWatermarkIntoRgba(rgba, {
      docName: 'Service-Contract.pdf',
      docHash: '9F31A8C2',
      dateIso: '2026-12-04',
      purpose: 'ACME CORP ONLY',
      preset: 'banknote-guilloche',
    });
    expect(encoded).toBe(true);

    // Confirm semi-transparent pixels in top half were untouched
    expect(rgba[3]).toBe(120);

    const decoded = decodeForensicWatermarkFromRgba(rgba);
    expect(decoded.found).toBe(true);
    expect(decoded.verifiedCrc).toBe(true);
    expect(decoded.docName).toBe('Service-Contract.pdf');
    expect(decoded.docHash).toBe('9F31A8C2');
    expect(decoded.dateIso).toBe('2026-12-04');
    expect(decoded.purpose).toBe('ACME CORP ONLY');
    expect(decoded.preset).toBe('banknote-guilloche');

    // Flip 1 bit inside the encoded payload region -> CRC-32 check MUST fail!
    const payloadStartOffset = 240 * 15 * 4 + 40 * 4;
    rgba[payloadStartOffset] ^= 0x01;
    const tampered = decodeForensicWatermarkFromRgba(rgba);
    expect(tampered.verifiedCrc).toBe(false);
  });
});
