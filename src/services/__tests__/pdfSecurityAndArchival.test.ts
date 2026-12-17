import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  DEFAULT_PDF_PERMISSIONS,
  encodePermissionsInt32,
  encryptPdfBytes,
  inspectPdfEncryptionState,
  unlockEncryptedPdfBytes,
} from '../pdfSecurityEngine';
import {
  exportCertificatePemBundle,
  generateLocalSigningCertificate,
  importPemCertificateBundle,
  signPdfWithCertificate,
  verifyPdfDigitalSignatures,
} from '../digitalSignatureEngine';
import { decodeOid, parseAsn1Node } from '../asn1CmsVerifier';
import {
  attachLocalFilesToPdfBytes,
  inspectPdfArchivalDetails,
  removeAttachmentFromPdfBytes,
  updatePdfMetadataBytes,
} from '../archivalEngine';
import {
  exportEncryptedSignatureVault,
  importEncryptedSignatureVault,
} from '../signatureVault';

async function makeSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle('Confidential Contract');
  doc.setAuthor('Acme Legal');
  const page = doc.addPage([595.28, 841.89]);
  page.drawText('LOCALPDF STUDIO SECURITY & ARCHIVAL TEST', { x: 48, y: 760, size: 16, font });
  return doc.save();
}

describe('Phase 8 & Phase 20 — Cryptography, ISO 128-bit Encryption, X.509 & ZUGFeRD Archival', () => {
  it('encrypts with ISO 32000-1 128-bit RC4, rejects wrong passwords, and unlocks cleanly', async () => {
    const plain = await makeSamplePdf();
    const enc = await encryptPdfBytes(plain, {
      userPassword: 'open-secret-2026',
      ownerPassword: 'master-owner-2026',
      permissions: {
        ...DEFAULT_PDF_PERMISSIONS,
        allowCopying: false,
        allowModifying: false,
      },
    });

    const encState = await inspectPdfEncryptionState(enc);
    expect(encState.isEncrypted).toBe(true);

    // Wrong password must fail
    await expect(unlockEncryptedPdfBytes(enc, 'wrong-pass')).rejects.toThrow();

    // Correct user password must decrypt losslessly back to readable PDF
    const unlocked = await unlockEncryptedPdfBytes(enc, 'open-secret-2026');
    expect((await inspectPdfEncryptionState(unlocked.bytes)).isEncrypted).toBe(false);
    const reloaded = await PDFDocument.load(unlocked.bytes);
    expect(reloaded.getPageCount()).toBe(1);
    expect(encodePermissionsInt32(DEFAULT_PDF_PERMISSIONS)).toBeLessThan(0);
  });

  it('generates RSA-2048 X.509 certificate, roundtrips PEM, signs PDF PKCS#7 /ByteRange, and detects tampering', async () => {
    const plain = await makeSamplePdf();
    const cert = await generateLocalSigningCertificate({
      commonName: 'Dr. Jane Tester',
      organization: 'LocalPDF Verification Lab',
      email: 'jane@localpdf.test',
      country: 'DE',
    });
    expect(cert.fingerprintSha256.length).toBeGreaterThanOrEqual(20);

    const pem = exportCertificatePemBundle(cert);
    expect(pem).toContain('-----BEGIN CERTIFICATE-----');
    expect(pem).toContain('-----BEGIN PRIVATE KEY-----');
    const reimported = await importPemCertificateBundle(pem, 'Fallback Label');
    expect(reimported.fingerprintSha256).toBe(cert.fingerprintSha256);
    expect(reimported.commonName).toBe('Dr. Jane Tester');
    expect(reimported.organization).toBe('LocalPDF Verification Lab');
    expect(reimported.email).toBe('jane@localpdf.test');
    expect(reimported.country).toBe('DE');
    expect(reimported.serialHex).toBe(cert.serialHex);

    const signed = await signPdfWithCertificate(plain, cert, {
      pageIndex: 0,
      xPercent: 10,
      yPercent: 75,
      widthPercent: 40,
      heightPercent: 12,
      reason: 'Approved for Production',
      location: 'Berlin, DE',
      contactInfo: 'jane@localpdf.test',
      visibleSeal: true,
    });

    const verified = await verifyPdfDigitalSignatures(signed);
    expect(verified.length).toBe(1);
    const sig = verified[0];
    expect(sig.byteRangeValid).toBe(true);
    expect(sig.coversEntireDocument).toBe(true);
    expect(sig.asn1Parsed).toBe(true);
    expect(sig.documentDigestMatches).toBe(true);
    expect(sig.cryptographicSignatureValid).toBe(true);
    expect(sig.verificationStatus).toBe('valid');
    expect(sig.digestAlgorithm).toBe('SHA-256');
    expect(sig.signatureAlgorithm).toContain('RSASSA-PKCS1-v1_5');
    expect(sig.computedDigestHex).toBe(sig.signedDigestHex);
    expect(sig.certificate?.subjectCommonName).toBe('Dr. Jane Tester');
    expect(sig.certificate?.subjectOrganization).toBe('LocalPDF Verification Lab');
    expect(sig.certificate?.publicKeyAlgorithm).toBe('RSA 2048-bit');
    expect(sig.certificate?.certSignatureValid).toBe(true);
    expect(sig.certificate?.isSelfSigned).toBe(true);
    expect(sig.chainVerified).toBe(true);
    expect(sig.signerName).toContain('Jane Tester');
    expect(sig.subFilter).toContain('pkcs7');

    // Attack 1: Flip a single bit inside the signed document body -> messageDigest mismatch detected!
    const bodyTampered = new Uint8Array(signed);
    bodyTampered[25] ^= 0x01;
    const afterBodyTamper = await verifyPdfDigitalSignatures(bodyTampered);
    expect(afterBodyTamper.length).toBe(1);
    expect(afterBodyTamper[0].asn1Parsed).toBe(true);
    expect(afterBodyTamper[0].documentDigestMatches).toBe(false);
    expect(afterBodyTamper[0].verificationStatus).toBe('tampered');
    expect(afterBodyTamper[0].computedDigestHex).not.toBe(afterBodyTamper[0].signedDigestHex);

    // Attack 2: Digest-Swap Forgery (attacker alters PDF body AND rewrites CMS messageDigest inside /Contents
    // to match the tampered body without possessing the RSA private key -> WebCrypto RSA verify MUST FAIL!)
    const newBodyHashHex = afterBodyTamper[0].computedDigestHex!;
    const oldHashHex = sig.signedDigestHex!;
    expect(newBodyHashHex.length).toBe(64);
    expect(oldHashHex.length).toBe(64);
    const oldAscii = new TextEncoder().encode(oldHashHex);
    const newAscii = new TextEncoder().encode(newBodyHashHex);
    const forgedBytes = new Uint8Array(bodyTampered);
    let hashOffset = -1;
    for (let i = 0; i <= forgedBytes.length - oldAscii.length; i++) {
      let match = true;
      for (let j = 0; j < oldAscii.length; j++) {
        if (forgedBytes[i + j] !== oldAscii[j]) {
          match = false;
          break;
        }
      }
      if (match) {
        hashOffset = i;
        break;
      }
    }
    expect(hashOffset).toBeGreaterThan(0);
    forgedBytes.set(newAscii, hashOffset);
    const afterForgery = await verifyPdfDigitalSignatures(forgedBytes);
    expect(afterForgery.length).toBe(1);
    expect(afterForgery[0].asn1Parsed).toBe(true);
    expect(afterForgery[0].documentDigestMatches).toBe(true); // forged digest matches altered body
    expect(afterForgery[0].cryptographicSignatureValid).toBe(false); // RSA-2048 signature verification rejects forgery!
    expect(afterForgery[0].verificationStatus).toBe('tampered');

    // Incremental update appended after signature -> revision remains cryptographically valid, flagged as modified after signing
    const extraSuffix = new TextEncoder().encode('\n% incremental update note\n');
    const incrementalBytes = new Uint8Array(signed.length + extraSuffix.length);
    incrementalBytes.set(signed, 0);
    incrementalBytes.set(extraSuffix, signed.length);
    const afterIncremental = await verifyPdfDigitalSignatures(incrementalBytes);
    expect(afterIncremental.length).toBe(1);
    expect(afterIncremental[0].documentDigestMatches).toBe(true);
    expect(afterIncremental[0].cryptographicSignatureValid).toBe(true);
    expect(afterIncremental[0].coversEntireDocument).toBe(false);
    expect(afterIncremental[0].verificationStatus).toBe('valid-with-incremental-updates');

    // Attack 3: Corrupt 1 byte inside the RSA-2048 signature OCTET STRING itself -> RSA verify rejects!
    const brMatch = new TextDecoder('latin1')
      .decode(signed)
      .match(/\/ByteRange\s*\[\s*0\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    expect(brMatch).toBeTruthy();
    const gapStart = parseInt(brMatch![1], 10);
    const gapEnd = parseInt(brMatch![2], 10);
    const sigCorrupted = new Uint8Array(signed);
    // Find last non-zero hex char inside `<HEX...0000>` (right inside the RSA signature bytes at the end of SignerInfo)
    let lastNonZeroIdx = gapEnd - 2;
    while (lastNonZeroIdx > gapStart + 10 && sigCorrupted[lastNonZeroIdx] === 0x30 /* '0' */) {
      lastNonZeroIdx--;
    }
    // Flip that hex ASCII nibble cleanly (`'0'..'9'/'A'..'F'`)
    sigCorrupted[lastNonZeroIdx - 4] =
      sigCorrupted[lastNonZeroIdx - 4] === 0x41 /* 'A' */ ? 0x42 /* 'B' */ : 0x41;
    const afterSigCorrupt = await verifyPdfDigitalSignatures(sigCorrupted);
    expect(afterSigCorrupt.length).toBe(1);
    expect(afterSigCorrupt[0].asn1Parsed).toBe(true);
    expect(afterSigCorrupt[0].documentDigestMatches).toBe(true);
    expect(afterSigCorrupt[0].cryptographicSignatureValid).toBe(false);
    expect(afterSigCorrupt[0].verificationStatus).toBe('tampered');
  });

  it('parses BER indefinite-length ASN.1 structures and CMS SignedData OIDs accurately', () => {
    // SEQUENCE (indefinite 0x80) { OID 1.2.840.113549.1.7.2, INTEGER 1 } EOC (00 00)
    const berBytes = new Uint8Array([
      0x30, 0x80,
      0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x07, 0x02,
      0x02, 0x01, 0x01,
      0x00, 0x00,
    ]);
    const node = parseAsn1Node(berBytes, 0);
    expect(node.indefinite).toBe(true);
    expect(node.children.length).toBe(2);
    expect(decodeOid(node.children[0].valueBytes)).toBe('1.2.840.113549.1.7.2');
    expect(node.children[1].valueBytes[0]).toBe(1);
    expect(node.end).toBe(berBytes.length);
  });

  it('exports and imports AES-256-GCM PBKDF2-120K encrypted .pdfvault signature backups', async () => {
    const sampleSigs = [
      {
        id: 'sig-1',
        name: 'Executive Ink',
        kind: 'draw' as const,
        inkColor: '#0f172a',
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        aspectRatio: 2.5,
        createdAt: Date.now(),
      },
    ];
    const vaultJson = await exportEncryptedSignatureVault(sampleSigs, 'strong-vault-passphrase');
    const parsed = JSON.parse(vaultJson);
    expect(parsed.cipher).toBe('AES-256-GCM');

    // Wrong passphrase fails
    await expect(importEncryptedSignatureVault(vaultJson, 'wrong-passphrase')).rejects.toThrow();

    // Right passphrase restores identically
    const restored = await importEncryptedSignatureVault(vaultJson, 'strong-vault-passphrase');
    expect(restored.length).toBe(1);
    expect(restored[0].name).toBe('Executive Ink');
  });

  it('attaches, parses ZUGFeRD XML, audits fonts, edits/sanitizes metadata, and removes attachments', async () => {
    const plain = await makeSamplePdf();
    const zugferdXml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>INV-2026-0099</ram:ID>
    <ram:IssueDateTime><udt:DateTimeString format="102">20261202</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty><ram:Name>Muster GmbH</ram:Name></ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>Kunde AG</ram:Name></ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:GrandTotalAmount>1190.00</ram:GrandTotalAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;

    const withAttachment = await attachLocalFilesToPdfBytes(plain, [
      {
        name: 'factur-x.xml',
        bytes: new TextEncoder().encode(zugferdXml),
        mimeType: 'application/xml',
        description: 'EN 16931 E-Invoice',
      },
    ]);

    const report = await inspectPdfArchivalDetails(withAttachment);
    expect(report.attachments.length).toBe(1);
    expect(report.attachments[0].isZugferdXml).toBe(true);
    expect(report.attachments[0].zugferdSummary?.invoiceId).toBe('INV-2026-0099');
    expect(report.attachments[0].zugferdSummary?.sellerName).toBe('Muster GmbH');
    expect(report.attachments[0].zugferdSummary?.grandTotal).toBe('1190.00');
    expect(report.fonts.some((f) => f.name.includes('Helvetica'))).toBe(true);

    // Update & sanitize metadata
    const cleaned = await updatePdfMetadataBytes(
      withAttachment,
      {
        title: 'Clean Archival Invoice',
        author: '',
        subject: 'ZUGFeRD Test',
        keywords: 'invoice, zugferd',
        creator: 'LocalPDF',
        producer: 'LocalPDF Studio',
      },
      true
    );
    const cleanedReport = await inspectPdfArchivalDetails(cleaned);
    expect(cleanedReport.metadata.title).toBe('Clean Archival Invoice');
    expect(cleanedReport.metadata.hasXmpMetadata).toBe(false);

    // Remove attachment
    const stripped = await removeAttachmentFromPdfBytes(cleaned, 'factur-x.xml');
    const strippedReport = await inspectPdfArchivalDetails(stripped);
    expect(strippedReport.attachments.length).toBe(0);
  });
});
