import {
  PDFArray,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
  PDFWriter,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type {
  DigitalSignOptions,
  LocalSigningCertificate,
  PreparedExternalSigningSession,
  SignatureKeyAlgorithm,
  TrustedRootCaEntry,
  VerifiedPdfSignatureInfo,
} from '../types/pdf';
import {
  parseAsn1Node,
  parseX509CertificateDer,
  verifyCmsPkcs7DetachedSignature,
  type TrustedRootCaAnchor,
} from './asn1CmsVerifier';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  VaultLockedError,
} from './encryptedStorageVault';
import {
  buildPkcs12Bundle,
  decryptEncryptedPrivateKeyInfoDer,
  parsePkcs12Bundle,
} from './pkcs12Parser';

const LEGACY_CERT_STORAGE_KEY = 'localpdf_x509_certificates_v1';
const ENCRYPTED_CERT_STORAGE_KEY = 'localpdf_x509_certificates_v2_enc';
const ENCRYPTED_ROOT_CA_STORAGE_KEY = 'localpdf_trusted_gov_roots_v2_enc';

// Volatile RAM caches (cleared immediately when vault is locked!)
let cachedCertificates: LocalSigningCertificate[] = [];
let cachedTrustedRootCas: TrustedRootCaEntry[] = [];

export interface GovernmentAuthorityExample {
  id: string;
  regionCode: string;
  title: string;
  lawOrStandard: string;
  typicalFormat: string;
  authorities: string;
  signingMethod: 'pkcs12-or-pem' | 'hardware-token' | 'both';
  sandboxPresetId?: 'de-eidas-qes' | 'tr-eimza-5070' | 'us-fpki-piv';
}

export const GOVERNMENT_AUTHORITY_CATALOG: GovernmentAuthorityExample[] = [
  {
    id: 'tr-btk-5070',
    regionCode: 'TR',
    title: 'Türkiye e-İmza & Mali Mühür (NES)',
    lawOrStandard: '5070 Sayılı Kanun · ETSI PAdES-B',
    typicalFormat: 'USB Token (AKİS / PKCS#11 → .p7s) or .p12/.pfx + Kamu SM Root .cer',
    authorities: 'TÜBİTAK Kamu SM, E-Güven, E-Tuğra, TürkTrust, UYAP',
    signingMethod: 'both',
    sandboxPresetId: 'tr-eimza-5070',
  },
  {
    id: 'de-eidas-qes',
    regionCode: 'DE',
    title: 'Germany / DACH Qualified Signature (QES) & ELSTER',
    lawOrStandard: 'EU eIDAS (910/2014) · BNetzA · ETSI PAdES-B',
    typicalFormat: '.pfx/.p12 (ELSTER / D-Trust / DATEV) or Smart Card (.p7s) + Root .crt',
    authorities: 'Bundesdruckerei D-Trust, T-Systems TeleSec, ELSTER, DATEV, Bundesnotarkammer',
    signingMethod: 'both',
    sandboxPresetId: 'de-eidas-qes',
  },
  {
    id: 'eu-eidas-eutl',
    regionCode: 'EU',
    title: 'EU eIDAS QES / QSeal (FR, AT, ES, CH, IT)',
    lawOrStandard: 'eIDAS EUTL · qcStatements (QES / QSeal / QSCD)',
    typicalFormat: '.p12/.pfx (ECDSA / RSA + Full Chain) or Smart Card .p7s + QTSP Root .pem',
    authorities: 'A-Trust (AT), SwissSign (CH), FNMT (ES), Certigna / ANSSI (FR), InfoCert (IT)',
    signingMethod: 'both',
    sandboxPresetId: 'de-eidas-qes',
  },
  {
    id: 'us-fpki-piv',
    regionCode: 'US',
    title: 'US Federal PKI, PIV / DoD CAC & Adobe AATL',
    lawOrStandard: 'FIPS 201 PIV · ESIGN / UETA · ISO 32000-2',
    typicalFormat: 'Smart Card (PIV/CAC → .p7s) or AATL .p12/.pfx + Federal Common Policy Root .cer',
    authorities: 'US Federal Common Policy CA, DoD Root CA, DigiCert / GlobalSign / Entrust AATL',
    signingMethod: 'both',
    sandboxPresetId: 'us-fpki-piv',
  },
];

/* ============================================================================
 * Pure-TS ASN.1 DER Encoding Helpers for X.509 v3, CMS PAdES & RFC 3161 TSA
 * ========================================================================== */
function concatDer(...parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(len);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function derLen(length: number): Uint8Array {
  if (length < 128) return new Uint8Array([length]);
  const bytes: number[] = [];
  let n = length;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n = Math.floor(n / 256);
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function derNode(tag: number, content: Uint8Array): Uint8Array {
  return concatDer(new Uint8Array([tag]), derLen(content.length), content);
}

const derSeq = (...items: Uint8Array[]) => derNode(0x30, concatDer(...items));
const derSet = (...items: Uint8Array[]) => derNode(0x31, concatDer(...items));
const derOctetString = (bytes: Uint8Array) => derNode(0x04, bytes);
const derNull = () => new Uint8Array([0x05, 0x00]);
const derBool = (val: boolean) => new Uint8Array([0x01, 0x01, val ? 0xff : 0x00]);
const derUtf8 = (str: string) => derNode(0x0c, new TextEncoder().encode(str));
const derPrintable = (str: string) =>
  derNode(0x13, new TextEncoder().encode(str.replace(/[^A-Za-z0-9 '()+,-./:=?]/g, ' ')));
const derIa5 = (str: string) => derNode(0x16, new TextEncoder().encode(str));
const derUtcTime = (d: Date) => {
  const yy = String(d.getUTCFullYear() % 100).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return derNode(0x17, new TextEncoder().encode(`${yy}${mm}${dd}${hh}${mi}${ss}Z`));
};

function derPositiveInt(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  const trimmed = bytes.subarray(start);
  if (trimmed[0] & 0x80) {
    return derNode(0x02, concatDer(new Uint8Array([0x00]), trimmed));
  }
  return derNode(0x02, trimmed);
}

function derSmallInt(val: number): Uint8Array {
  return new Uint8Array([0x02, 0x01, val & 0xff]);
}

function derBitString(bytes: Uint8Array, unusedBits = 0): Uint8Array {
  return derNode(0x03, concatDer(new Uint8Array([unusedBits]), bytes));
}

function derOid(dotOid: string): Uint8Array {
  const arcs = dotOid.split('.').map((n) => parseInt(n, 10));
  const out: number[] = [40 * arcs[0] + arcs[1]];
  for (let i = 2; i < arcs.length; i++) {
    let v = arcs[i];
    if (v === 0) {
      out.push(0);
      continue;
    }
    const stack: number[] = [];
    while (v > 0) {
      stack.unshift(v & 0x7f);
      v = Math.floor(v / 128);
    }
    for (let k = 0; k < stack.length - 1; k++) out.push(stack[k] | 0x80);
    out.push(stack[stack.length - 1]);
  }
  return derNode(0x06, new Uint8Array(out));
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToHexUpper(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function buildX500Name(cn: string, org: string, country: string, email: string): Uint8Array {
  const rdns: Uint8Array[] = [];
  if (country.trim()) {
    rdns.push(
      derSet(derSeq(derOid('2.5.4.6'), derPrintable(country.trim().slice(0, 2).toUpperCase())))
    );
  }
  if (org.trim()) {
    rdns.push(derSet(derSeq(derOid('2.5.4.10'), derUtf8(org.trim()))));
  }
  rdns.push(derSet(derSeq(derOid('2.5.4.3'), derUtf8(cn.trim() || 'Authorized Signer'))));
  if (email.trim()) {
    rdns.push(derSet(derSeq(derOid('1.2.840.113549.1.9.1'), derIa5(email.trim()))));
  }
  return derSeq(...rdns);
}

/**
 * Converts WebCrypto IEEE P1363 ECDSA `(r || s)` into ASN.1 DER `SEQUENCE { INTEGER r, INTEGER s }`.
 */
function ecdsaP1363ToDer(p1363: Uint8Array): Uint8Array {
  const half = Math.floor(p1363.length / 2);
  const r = p1363.subarray(0, half);
  const s = p1363.subarray(half);
  return derSeq(derPositiveInt(r), derPositiveInt(s));
}

async function importSigningPrivateKey(
  pkcs8Der: Uint8Array,
  hintAlg?: SignatureKeyAlgorithm
): Promise<{
  privateKey: CryptoKey;
  keyAlgorithm: SignatureKeyAlgorithm;
  hashAlg: 'SHA-256' | 'SHA-384' | 'SHA-512';
}> {
  const attempts: Array<{
    keyAlgorithm: SignatureKeyAlgorithm;
    importParams: RsaHashedImportParams | EcKeyImportParams;
    hashAlg: 'SHA-256' | 'SHA-384' | 'SHA-512';
  }> = [
    {
      keyAlgorithm: 'RSA',
      importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      hashAlg: 'SHA-256',
    },
    {
      keyAlgorithm: 'ECDSA-P256',
      importParams: { name: 'ECDSA', namedCurve: 'P-256' },
      hashAlg: 'SHA-256',
    },
    {
      keyAlgorithm: 'ECDSA-P384',
      importParams: { name: 'ECDSA', namedCurve: 'P-384' },
      hashAlg: 'SHA-384',
    },
    {
      keyAlgorithm: 'ECDSA-P521',
      importParams: { name: 'ECDSA', namedCurve: 'P-521' },
      hashAlg: 'SHA-512',
    },
  ];

  if (hintAlg) {
    attempts.sort((a, b) => (a.keyAlgorithm === hintAlg ? -1 : b.keyAlgorithm === hintAlg ? 1 : 0));
  }

  for (const cand of attempts) {
    try {
      const privateKey = await crypto.subtle.importKey(
        'pkcs8',
        new Uint8Array(pkcs8Der),
        cand.importParams,
        false,
        ['sign']
      );
      return { privateKey, keyAlgorithm: cand.keyAlgorithm, hashAlg: cand.hashAlg };
    } catch {
      // try next algorithm
    }
  }
  throw new Error(
    'Could not import PKCS#8 private key (supported algorithms: RSA-2048/3072/4096 and ECDSA P-256/P-384/P-521).'
  );
}

/* ============================================================================
 * AES-256-GCM Encrypted-at-Rest Certificate & Trusted Gov Root CA Storage
 * ========================================================================== */
export function clearCachedKeystoreInMemory(): void {
  cachedCertificates = [];
  cachedTrustedRootCas = [];
}

/**
 * Synchronous read of the already-decrypted RAM cache (never reads plaintext private keys).
 * Call `loadLocalCertificatesAsync()` at startup / modal open to hydrate from AES-256-GCM storage.
 */
export function loadLocalCertificates(): LocalSigningCertificate[] {
  return cachedCertificates;
}

export function getCachedTrustedRootCas(): TrustedRootCaEntry[] {
  return cachedTrustedRootCas;
}

/**
 * Decrypts saved X.509 certificates & PKCS#8 private keys from AES-256-GCM storage.
 * Automatically migrates & wipes any legacy plaintext `localpdf_x509_certificates_v1` entry.
 */
export async function loadLocalCertificatesAsync(): Promise<LocalSigningCertificate[]> {
  if (typeof localStorage === 'undefined') {
    return cachedCertificates;
  }

  const encRaw = localStorage.getItem(ENCRYPTED_CERT_STORAGE_KEY);
  if (encRaw) {
    const { data, wasLegacyPlaintext } = await decryptVaultPayload<LocalSigningCertificate[]>(encRaw);
    const list = Array.isArray(data) ? data : [];
    cachedCertificates = list;
    if (wasLegacyPlaintext) {
      await saveLocalCertificatesAsync(list);
    }
    return list;
  }

  // Transparently migrate legacy plaintext localStorage certificates to AES-256-GCM & wipe plaintext
  const legacyRaw = localStorage.getItem(LEGACY_CERT_STORAGE_KEY);
  if (legacyRaw) {
    try {
      const parsed = JSON.parse(legacyRaw);
      const list = Array.isArray(parsed) ? (parsed as LocalSigningCertificate[]) : [];
      cachedCertificates = list;
      await saveLocalCertificatesAsync(list);
      localStorage.removeItem(LEGACY_CERT_STORAGE_KEY);
      return list;
    } catch {
      localStorage.removeItem(LEGACY_CERT_STORAGE_KEY);
    }
  }

  cachedCertificates = [];
  return [];
}

/**
 * Encrypts all X.509 signing identities (including PKCS#8 private keys) with AES-256-GCM
 * before persisting. Legacy plaintext key is always removed.
 */
export async function saveLocalCertificatesAsync(
  certs: LocalSigningCertificate[]
): Promise<void> {
  cachedCertificates = certs;
  const envelope = await encryptVaultPayload(certs);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(ENCRYPTED_CERT_STORAGE_KEY, JSON.stringify(envelope));
    localStorage.removeItem(LEGACY_CERT_STORAGE_KEY);
  }
}

/** Backward-compatible fire-and-forget wrapper (encrypts asynchronously). */
export function saveLocalCertificates(certs: LocalSigningCertificate[]): void {
  cachedCertificates = certs;
  void saveLocalCertificatesAsync(certs).catch((err) => {
    if (!(err instanceof VaultLockedError)) {
      console.warn('Encrypted certificate vault write error:', err);
    }
  });
}

export async function loadTrustedRootCasAsync(): Promise<TrustedRootCaEntry[]> {
  if (typeof localStorage === 'undefined') {
    return cachedTrustedRootCas;
  }
  const raw = localStorage.getItem(ENCRYPTED_ROOT_CA_STORAGE_KEY);
  if (!raw) {
    cachedTrustedRootCas = [];
    return [];
  }
  const { data, wasLegacyPlaintext } = await decryptVaultPayload<TrustedRootCaEntry[]>(raw);
  const list = Array.isArray(data) ? data : [];
  cachedTrustedRootCas = list;
  if (wasLegacyPlaintext) {
    await saveTrustedRootCasAsync(list);
  }
  return list;
}

export async function saveTrustedRootCasAsync(roots: TrustedRootCaEntry[]): Promise<void> {
  cachedTrustedRootCas = roots;
  const envelope = await encryptVaultPayload(roots);
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(ENCRYPTED_ROOT_CA_STORAGE_KEY, JSON.stringify(envelope));
  }
}

/**
 * Imports one or more official Government / eIDAS / AATL Root or Intermediate CA certificates
 * from `.cer`, `.crt`, `.der`, or multi-cert `.pem` files.
 */
export async function importTrustedRootCaBytes(
  fileBytes: Uint8Array,
  meta: {
    labelFallback?: string;
    regionCode?: string;
    authorityCategory?: TrustedRootCaEntry['authorityCategory'];
  } = {}
): Promise<TrustedRootCaEntry[]> {
  const asText = new TextDecoder('latin1').decode(fileBytes);
  const certDerList: Uint8Array[] = [];

  const pemBlocks = Array.from(
    asText.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/g)
  );
  if (pemBlocks.length > 0) {
    for (const m of pemBlocks) {
      certDerList.push(base64ToBytes(m[1]));
    }
  } else {
    // Raw binary DER `.cer` / `.crt` / `.der`
    certDerList.push(fileBytes);
  }

  const imported: TrustedRootCaEntry[] = [];
  for (const der of certDerList) {
    const parsed = await parseX509CertificateDer(der);
    const cn = parsed.subjectAttrs.CN || meta.labelFallback || 'Trusted Root CA';
    const org = parsed.subjectAttrs.O || cn;
    const country = parsed.subjectAttrs.C || meta.regionCode || 'EU';
    imported.push({
      id: crypto.randomUUID(),
      label: meta.labelFallback && certDerList.length === 1 ? meta.labelFallback : cn,
      regionCode: (meta.regionCode || country || 'GLOBAL').toUpperCase(),
      authorityCategory: meta.authorityCategory || 'government',
      subjectCommonName: cn,
      organization: org,
      country: country.toUpperCase(),
      fingerprintSha256: parsed.fingerprintSha256,
      validFromIso: parsed.validFrom ? parsed.validFrom.toISOString().slice(0, 10) : '',
      validToIso: parsed.validTo ? parsed.validTo.toISOString().slice(0, 10) : '',
      certDerBase64: bytesToBase64(parsed.rawDer),
      addedAt: Date.now(),
    });
  }

  if (imported.length === 0) {
    throw new Error('No valid X.509 Root CA certificate found in the uploaded file.');
  }
  return imported;
}

/* ============================================================================
 * Local X.509 v3 Certificate Generator & Government 2-Tier Sandbox Chain Builder
 * ========================================================================== */
export async function generateLocalSigningCertificate(params: {
  commonName: string;
  organization: string;
  email: string;
  country: string;
  keyAlgorithm?: SignatureKeyAlgorithm;
}): Promise<LocalSigningCertificate> {
  const keyAlgorithm: SignatureKeyAlgorithm = params.keyAlgorithm || 'RSA';
  let keyPair: CryptoKeyPair;
  let sigAlgDer: Uint8Array;
  let signParams: AlgorithmIdentifier | EcdsaParams;

  if (keyAlgorithm === 'ECDSA-P256' || keyAlgorithm === 'ECDSA-P384') {
    const namedCurve = keyAlgorithm === 'ECDSA-P384' ? 'P-384' : 'P-256';
    const hash = keyAlgorithm === 'ECDSA-P384' ? 'SHA-384' : 'SHA-256';
    keyPair = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve },
      true,
      ['sign', 'verify']
    );
    sigAlgDer = derSeq(derOid(hash === 'SHA-384' ? '1.2.840.10045.4.3.3' : '1.2.840.10045.4.3.2'));
    signParams = { name: 'ECDSA', hash };
  } else {
    keyPair = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    sigAlgDer = derSeq(derOid('1.2.840.113549.1.1.11'), derNull());
    signParams = 'RSASSA-PKCS1-v1_5';
  }

  const spkiDer = new Uint8Array(await crypto.subtle.exportKey('spki', keyPair.publicKey));
  const pkcs8Der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));

  const serialBytes = new Uint8Array(8);
  crypto.getRandomValues(serialBytes);
  serialBytes[0] &= 0x7f;
  if (serialBytes[0] === 0) serialBytes[0] = 0x42;

  const validFrom = new Date(Date.now() - 60_000);
  const validTo = new Date(Date.now() + 5 * 365 * 24 * 3600 * 1000);

  const x500Name = buildX500Name(
    params.commonName,
    params.organization,
    params.country || 'US',
    params.email
  );

  // X.509 v3 KeyUsage: digitalSignature (bit 0) | contentCommitment/nonRepudiation (bit 1)
  const keyUsageExt = derSeq(
    derOid('2.5.29.15'),
    derBool(true),
    derOctetString(new Uint8Array([0x03, 0x02, 0x06, 0xc0]))
  );
  const extensionsExplicit = derNode(0xa3, derSeq(keyUsageExt));

  const tbsCert = derSeq(
    derNode(0xa0, derSmallInt(2)),
    derPositiveInt(serialBytes),
    sigAlgDer,
    x500Name,
    derSeq(derUtcTime(validFrom), derUtcTime(validTo)),
    x500Name,
    spkiDer,
    extensionsExplicit
  );

  const rawSig = new Uint8Array(
    await crypto.subtle.sign(signParams, keyPair.privateKey, new Uint8Array(tbsCert))
  );
  const encodedSig = keyAlgorithm.startsWith('ECDSA') ? ecdsaP1363ToDer(rawSig) : rawSig;
  const certDer = derSeq(tbsCert, sigAlgDer, derBitString(encodedSig));

  const parsed = await parseX509CertificateDer(certDer);
  const shortFp = parsed.fingerprintSha256.split(':').slice(0, 10).join(':');

  return {
    id: crypto.randomUUID(),
    commonName: params.commonName.trim() || 'Authorized Signer',
    organization: params.organization.trim() || 'pullMyDesk Self-Certified',
    email: params.email.trim(),
    country: (params.country.trim() || 'US').slice(0, 2).toUpperCase(),
    serialHex: bytesToHexUpper(serialBytes),
    fingerprintSha256: shortFp,
    validFromIso: validFrom.toISOString().slice(0, 10),
    validToIso: validTo.toISOString().slice(0, 10),
    certDerBase64: bytesToBase64(certDer),
    pkcs8PrivateKeyBase64: bytesToBase64(pkcs8Der),
    issuerCommonName: parsed.issuerAttrs.CN || params.commonName,
    issuerOrganization: parsed.issuerAttrs.O || params.organization,
    keyAlgorithm,
    sourceFormat: 'self-signed',
    qcStatements: parsed.qcStatements,
  };
}

/**
 * Generates a clearly marked 2-tier SANDBOX/TEST Government CA hierarchy
 * (Trusted Root CA -> Qualified End-Entity Leaf with real ETSI eIDAS `qcStatements`,
 * `KeyUsage: contentCommitment`, and `Document Signing` EKU) so users can test
 * full PAdES-B + Government CA-chain + QES verification workflows 100% offline.
 */
export async function generateGovernmentSandboxChain(params: {
  preset: 'de-eidas-qes' | 'tr-eimza-5070' | 'us-fpki-piv';
  signerCommonName: string;
  signerEmail?: string;
}): Promise<{
  leafCert: LocalSigningCertificate;
  rootCaEntry: TrustedRootCaEntry;
}> {
  const presetConfig = {
    'de-eidas-qes': {
      regionCode: 'DE',
      country: 'DE',
      rootCn: 'DE eIDAS QES Sandbox Test Root CA',
      rootOrg: 'pullMyDesk Sandbox QTSP (TEST ONLY)',
      leafOrg: 'eIDAS Qualified Citizen Identity (TEST)',
      keyAlg: 'ECDSA-P256' as SignatureKeyAlgorithm,
      includeQcSscd: true,
      qcTypeOid: '0.4.0.1862.1.6.1', // QES
      policyOid: '0.4.0.194112.1.2', // QCP-n-qscd
    },
    'tr-eimza-5070': {
      regionCode: 'TR',
      country: 'TR',
      rootCn: 'TR 5070 e-Imza Kamu SM Sandbox Test Root CA',
      rootOrg: 'pullMyDesk Sandbox ESHS (TEST ONLY)',
      leafOrg: '5070 Nitelikli Elektronik Sertifika (TEST)',
      keyAlg: 'RSA' as SignatureKeyAlgorithm,
      includeQcSscd: true,
      qcTypeOid: '0.4.0.1862.1.6.1', // QES / NES
      policyOid: '0.4.0.194112.1.2',
    },
    'us-fpki-piv': {
      regionCode: 'US',
      country: 'US',
      rootCn: 'US Federal PKI PIV Sandbox Test Root CA',
      rootOrg: 'pullMyDesk Sandbox Federal PKI (TEST ONLY)',
      leafOrg: 'PIV Government Signer Identity (TEST)',
      keyAlg: 'ECDSA-P256' as SignatureKeyAlgorithm,
      includeQcSscd: false,
      qcTypeOid: '0.4.0.1862.1.6.1',
      policyOid: '2.16.840.1.101.3.2.1.3.13',
    },
  }[params.preset];

  const isEcdsa = presetConfig.keyAlg === 'ECDSA-P256';
  const genKey = () =>
    isEcdsa
      ? crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      : crypto.subtle.generateKey(
          {
            name: 'RSASSA-PKCS1-v1_5',
            modulusLength: 2048,
            publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
            hash: 'SHA-256',
          },
          true,
          ['sign', 'verify']
        );

  const sigAlgDer = isEcdsa
    ? derSeq(derOid('1.2.840.10045.4.3.2'))
    : derSeq(derOid('1.2.840.113549.1.1.11'), derNull());
  const signParams: AlgorithmIdentifier | EcdsaParams = isEcdsa
    ? { name: 'ECDSA', hash: 'SHA-256' }
    : 'RSASSA-PKCS1-v1_5';

  const [rootKp, leafKp] = await Promise.all([genKey(), genKey()]);
  const rootSpki = new Uint8Array(await crypto.subtle.exportKey('spki', rootKp.publicKey));
  const leafSpki = new Uint8Array(await crypto.subtle.exportKey('spki', leafKp.publicKey));
  const leafPkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', leafKp.privateKey));

  const randSerial = () => {
    const b = new Uint8Array(8);
    crypto.getRandomValues(b);
    b[0] = (b[0] & 0x7f) || 0x2a;
    return b;
  };
  const rootSerial = randSerial();
  const leafSerial = randSerial();

  const validFrom = new Date(Date.now() - 60_000);
  const rootValidTo = new Date(Date.now() + 10 * 365 * 24 * 3600 * 1000);
  const leafValidTo = new Date(Date.now() + 3 * 365 * 24 * 3600 * 1000);

  const rootName = buildX500Name(presetConfig.rootCn, presetConfig.rootOrg, presetConfig.country, '');
  const leafName = buildX500Name(
    params.signerCommonName.trim() || 'Authorized Government Signer',
    presetConfig.leafOrg,
    presetConfig.country,
    params.signerEmail || ''
  );

  // 1. Self-signed Sandbox Root CA (BasicConstraints CA:TRUE, KeyUsage keyCertSign + cRLSign)
  const rootBasicConstraints = derSeq(
    derOid('2.5.29.19'),
    derBool(true),
    derOctetString(derSeq(derBool(true)))
  );
  const rootKeyUsage = derSeq(
    derOid('2.5.29.15'),
    derBool(true),
    derOctetString(new Uint8Array([0x03, 0x02, 0x01, 0x06])) // keyCertSign | cRLSign
  );
  const rootTbs = derSeq(
    derNode(0xa0, derSmallInt(2)),
    derPositiveInt(rootSerial),
    sigAlgDer,
    rootName,
    derSeq(derUtcTime(validFrom), derUtcTime(rootValidTo)),
    rootName,
    rootSpki,
    derNode(0xa3, derSeq(rootBasicConstraints, rootKeyUsage))
  );
  const rootRawSig = new Uint8Array(
    await crypto.subtle.sign(signParams, rootKp.privateKey, new Uint8Array(rootTbs))
  );
  const rootCertDer = derSeq(
    rootTbs,
    sigAlgDer,
    derBitString(isEcdsa ? ecdsaP1363ToDer(rootRawSig) : rootRawSig)
  );

  // 2. Qualified End-Entity Leaf signed by Sandbox Root CA (with KeyUsage, EKU, Policy, qcStatements)
  const leafKeyUsage = derSeq(
    derOid('2.5.29.15'),
    derBool(true),
    derOctetString(new Uint8Array([0x03, 0x02, 0x06, 0xc0])) // digitalSignature + contentCommitment
  );
  const leafEku = derSeq(
    derOid('2.5.29.37'),
    derOctetString(derSeq(derOid('1.3.6.1.4.1.311.10.3.12'), derOid('1.2.840.113583.1.1.5')))
  );
  const leafPolicies = derSeq(
    derOid('2.5.29.32'),
    derOctetString(derSeq(derSeq(derOid(presetConfig.policyOid))))
  );
  const qcItems: Uint8Array[] = [
    derSeq(derOid('0.4.0.1862.1.1')), // QcCompliance
    derSeq(derOid('0.4.0.1862.1.6'), derSeq(derOid(presetConfig.qcTypeOid))), // QcType
  ];
  if (presetConfig.includeQcSscd) {
    qcItems.push(derSeq(derOid('0.4.0.1862.1.4'))); // QcSSCD
  }
  const leafQcExt = derSeq(derOid('1.3.6.1.5.5.7.1.3'), derOctetString(derSeq(...qcItems)));

  const leafTbs = derSeq(
    derNode(0xa0, derSmallInt(2)),
    derPositiveInt(leafSerial),
    sigAlgDer,
    rootName, // Issuer = Root CA
    derSeq(derUtcTime(validFrom), derUtcTime(leafValidTo)),
    leafName,
    leafSpki,
    derNode(0xa3, derSeq(leafKeyUsage, leafEku, leafPolicies, leafQcExt))
  );
  const leafRawSig = new Uint8Array(
    await crypto.subtle.sign(signParams, rootKp.privateKey, new Uint8Array(leafTbs))
  );
  const leafCertDer = derSeq(
    leafTbs,
    sigAlgDer,
    derBitString(isEcdsa ? ecdsaP1363ToDer(leafRawSig) : leafRawSig)
  );

  const parsedRoot = await parseX509CertificateDer(rootCertDer);
  const parsedLeaf = await parseX509CertificateDer(leafCertDer);

  const rootCaEntry: TrustedRootCaEntry = {
    id: crypto.randomUUID(),
    label: presetConfig.rootCn,
    regionCode: presetConfig.regionCode,
    authorityCategory: 'sandbox-test',
    subjectCommonName: presetConfig.rootCn,
    organization: presetConfig.rootOrg,
    country: presetConfig.country,
    fingerprintSha256: parsedRoot.fingerprintSha256,
    validFromIso: validFrom.toISOString().slice(0, 10),
    validToIso: rootValidTo.toISOString().slice(0, 10),
    certDerBase64: bytesToBase64(rootCertDer),
    addedAt: Date.now(),
  };

  const leafCert: LocalSigningCertificate = {
    id: crypto.randomUUID(),
    commonName: parsedLeaf.subjectAttrs.CN || params.signerCommonName,
    organization: presetConfig.leafOrg,
    email: params.signerEmail || '',
    country: presetConfig.country,
    serialHex: parsedLeaf.serialHex,
    fingerprintSha256: parsedLeaf.fingerprintSha256.split(':').slice(0, 10).join(':'),
    validFromIso: validFrom.toISOString().slice(0, 10),
    validToIso: leafValidTo.toISOString().slice(0, 10),
    certDerBase64: bytesToBase64(leafCertDer),
    pkcs8PrivateKeyBase64: bytesToBase64(leafPkcs8),
    issuerCommonName: presetConfig.rootCn,
    issuerOrganization: presetConfig.rootOrg,
    caChainDerBase64: [bytesToBase64(rootCertDer)],
    keyAlgorithm: presetConfig.keyAlg,
    sourceFormat: 'gov-test-ca',
    qcStatements: parsedLeaf.qcStatements,
  };

  return { leafCert, rootCaEntry };
}

/* ============================================================================
 * Portable .PEM & Password-Encrypted Government .P12 / .PFX Import & Export
 * ========================================================================== */
export function exportCertificatePemBundle(cert: LocalSigningCertificate): string {
  const wrap64 = (b64: string) => b64.match(/.{1,64}/g)?.join('\n') || b64;
  const blocks = [
    `# pullMyDesk Signing Identity: ${cert.commonName}`,
    `-----BEGIN CERTIFICATE-----`,
    wrap64(cert.certDerBase64),
    `-----END CERTIFICATE-----`,
  ];
  for (const chainB64 of cert.caChainDerBase64 || []) {
    blocks.push(
      `-----BEGIN CERTIFICATE-----`,
      wrap64(chainB64),
      `-----END CERTIFICATE-----`
    );
  }
  blocks.push(
    `-----BEGIN PRIVATE KEY-----`,
    wrap64(cert.pkcs8PrivateKeyBase64),
    `-----END PRIVATE KEY-----`
  );
  return blocks.join('\n');
}

export async function exportCertificatePkcs12Bundle(
  cert: LocalSigningCertificate,
  password: string
): Promise<Uint8Array> {
  if (!password || password.length < 4) {
    throw new Error('Choose a PKCS#12 (.p12) export password of at least 4 characters.');
  }
  return buildPkcs12Bundle({
    leafCertDer: base64ToBytes(cert.certDerBase64),
    caChainDer: (cert.caChainDerBase64 || []).map((b64) => base64ToBytes(b64)),
    pkcs8PrivateKeyDer: base64ToBytes(cert.pkcs8PrivateKeyBase64),
    password,
    friendlyName: cert.commonName,
  });
}

async function buildCertificateRecordFromDer(params: {
  leafCertDer: Uint8Array;
  caChainDer: Uint8Array[];
  pkcs8KeyDer: Uint8Array;
  sourceFormat: 'pkcs12' | 'pem';
  labelFallback: string;
}): Promise<LocalSigningCertificate> {
  const { keyAlgorithm } = await importSigningPrivateKey(params.pkcs8KeyDer);
  const parsed = await parseX509CertificateDer(params.leafCertDer);
  const shortFp = parsed.fingerprintSha256.split(':').slice(0, 10).join(':');

  return {
    id: crypto.randomUUID(),
    commonName: parsed.subjectAttrs.CN || params.labelFallback,
    organization: parsed.subjectAttrs.O || parsed.issuerAttrs.O || 'Imported X.509 Identity',
    email: parsed.subjectAttrs.E || '',
    country: parsed.subjectAttrs.C || 'EU',
    serialHex: parsed.serialHex,
    fingerprintSha256: shortFp,
    validFromIso: parsed.validFrom
      ? parsed.validFrom.toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    validToIso: parsed.validTo
      ? parsed.validTo.toISOString().slice(0, 10)
      : 'Certificate Validity',
    certDerBase64: bytesToBase64(parsed.rawDer),
    pkcs8PrivateKeyBase64: bytesToBase64(params.pkcs8KeyDer),
    issuerCommonName: parsed.issuerAttrs.CN || '',
    issuerOrganization: parsed.issuerAttrs.O || '',
    caChainDerBase64: params.caChainDer.map((c) => bytesToBase64(c)),
    keyAlgorithm,
    sourceFormat: params.sourceFormat,
    qcStatements: parsed.qcStatements,
  };
}

/**
 * Imports a password-protected government / QES / enterprise `.p12` or `.pfx` container
 * (supports PBES2 AES-128/192/256-CBC, 3DES-CBC, and legacy PKCS#12 PBE 3DES / RC2,
 * plus full Intermediate/Root CA chain extraction and RSA or ECDSA keys).
 */
export async function importPkcs12CertificateBundle(
  p12Bytes: Uint8Array,
  password: string,
  labelFallback = 'Imported Government Certificate'
): Promise<LocalSigningCertificate> {
  const parsedP12 = await parsePkcs12Bundle(p12Bytes, password);
  return buildCertificateRecordFromDer({
    leafCertDer: parsedP12.leafCertDer,
    caChainDer: parsedP12.caChainDer,
    pkcs8KeyDer: parsedP12.pkcs8PrivateKeyDer,
    sourceFormat: 'pkcs12',
    labelFallback: parsedP12.friendlyName || labelFallback,
  });
}

/**
 * Imports a PEM bundle containing one or more X.509 certificates (leaf + CA chain)
 * plus either a plain `PRIVATE KEY` or password-protected `ENCRYPTED PRIVATE KEY` (PKCS#8).
 */
export async function importPemCertificateBundle(
  pemText: string,
  labelFallback = 'Imported Certificate',
  password?: string
): Promise<LocalSigningCertificate> {
  const certMatches = Array.from(
    pemText.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/g)
  );
  const plainKeyMatch = pemText.match(
    /-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/
  );
  const encKeyMatch = pemText.match(
    /-----BEGIN ENCRYPTED PRIVATE KEY-----([\s\S]+?)-----END ENCRYPTED PRIVATE KEY-----/
  );

  if (certMatches.length === 0 || (!plainKeyMatch && !encKeyMatch)) {
    throw new Error(
      'PEM file must contain -----BEGIN CERTIFICATE----- and -----BEGIN [ENCRYPTED] PRIVATE KEY----- (PKCS#8).'
    );
  }

  const allCertDers = certMatches.map((m) => base64ToBytes(m[1]));
  const leafCertDer = allCertDers[0];
  const caChainDer = allCertDers.slice(1);

  let pkcs8KeyDer: Uint8Array;
  if (encKeyMatch) {
    if (!password) {
      throw new Error('This PEM private key is password-encrypted. Please enter its password.');
    }
    pkcs8KeyDer = await decryptEncryptedPrivateKeyInfoDer(base64ToBytes(encKeyMatch[1]), password);
  } else {
    pkcs8KeyDer = base64ToBytes(plainKeyMatch![1]);
  }

  return buildCertificateRecordFromDer({
    leafCertDer,
    caChainDer,
    pkcs8KeyDer,
    sourceFormat: 'pem',
    labelFallback,
  });
}

/* ============================================================================
 * Optional RFC 3161 Qualified Timestamping Authority (TSA) Client (PAdES-B-T)
 * ========================================================================== */
function buildRfc3161TimeStampReqDer(sha256Imprint: Uint8Array): Uint8Array {
  const nonce = new Uint8Array(8);
  crypto.getRandomValues(nonce);
  nonce[0] &= 0x7f;

  const messageImprint = derSeq(
    derSeq(derOid('2.16.840.1.101.3.4.2.1'), derNull()), // SHA-256
    derOctetString(sha256Imprint)
  );
  return derSeq(
    derSmallInt(1), // version v1
    messageImprint,
    derPositiveInt(nonce),
    derBool(true) // certReq = TRUE
  );
}

async function requestRfc3161TimestampToken(
  tsaUrl: string,
  signatureValueBytes: Uint8Array
): Promise<Uint8Array> {
  const imprint = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new Uint8Array(signatureValueBytes))
  );
  const reqDer = buildRfc3161TimeStampReqDer(imprint);
  const resp = await fetch(tsaUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/timestamp-query' },
    body: new Uint8Array(reqDer),
  });
  if (!resp.ok) {
    throw new Error(`TSA server responded with HTTP ${resp.status}`);
  }
  const respBytes = new Uint8Array(await resp.arrayBuffer());
  const root = parseAsn1Node(respBytes, 0);
  // TimeStampResp ::= SEQUENCE { status PKIStatusInfo, timeStampToken ContentInfo OPTIONAL }
  if (root.tag !== 0x30 || root.children.length < 2) {
    throw new Error('TSA server returned a response without a valid RFC 3161 timeStampToken.');
  }
  return root.children[1].rawBytes;
}

/* ============================================================================
 * CMS / ETSI PAdES SignedData Builder (RSA + ECDSA, Full CA Chain, signingCertV2)
 * ========================================================================== */
function compareDerBytesLex(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

async function buildCmsDetachedDer(params: {
  cert: LocalSigningCertificate;
  signedRangeBytes: Uint8Array;
  signingDate: Date;
  isPadesBaseline: boolean;
  tsaUrl?: string;
}): Promise<Uint8Array> {
  const { cert, signedRangeBytes, signingDate, isPadesBaseline, tsaUrl } = params;
  const certDer = base64ToBytes(cert.certDerBase64);
  const pkcs8Der = base64ToBytes(cert.pkcs8PrivateKeyBase64);
  const chainDers = (cert.caChainDerBase64 || []).map((b64) => base64ToBytes(b64));

  const { privateKey, keyAlgorithm, hashAlg } = await importSigningPrivateKey(
    pkcs8Der,
    cert.keyAlgorithm
  );

  // Compute exact document digest matching key curve / RSA hash
  const documentDigest = new Uint8Array(
    await crypto.subtle.digest(hashAlg, new Uint8Array(signedRangeBytes))
  );

  const digestOid =
    hashAlg === 'SHA-512'
      ? '2.16.840.1.101.3.4.2.3'
      : hashAlg === 'SHA-384'
        ? '2.16.840.1.101.3.4.2.2'
        : '2.16.840.1.101.3.4.2.1';
  const digestAlgId = derSeq(derOid(digestOid), derNull());

  const sigAlgId =
    keyAlgorithm === 'RSA'
      ? derSeq(derOid('1.2.840.113549.1.1.1'), derNull()) // rsaEncryption
      : keyAlgorithm === 'ECDSA-P384'
        ? derSeq(derOid('1.2.840.10045.4.3.3')) // ecdsa-with-SHA384
        : keyAlgorithm === 'ECDSA-P521'
          ? derSeq(derOid('1.2.840.10045.4.3.4')) // ecdsa-with-SHA512
          : derSeq(derOid('1.2.840.10045.4.3.2')); // ecdsa-with-SHA256

  let issuerRaw: Uint8Array;
  let serialRaw: Uint8Array;
  try {
    const parsedCert = await parseX509CertificateDer(certDer);
    issuerRaw = parsedCert.rawIssuerBytes;
    serialRaw = parsedCert.rawSerialNodeBytes;
  } catch {
    const serialBytes = new Uint8Array(
      (cert.serialHex.match(/.{1,2}/g) || ['42']).map((h) => parseInt(h, 16))
    );
    issuerRaw = buildX500Name(cert.commonName, cert.organization, cert.country, cert.email);
    serialRaw = derPositiveInt(serialBytes);
  }

  // Authenticated SignedAttributes
  const attrContentType = derSeq(
    derOid('1.2.840.113549.1.9.3'),
    derSet(derOid('1.2.840.113549.1.7.1'))
  );
  const attrSigningTime = derSeq(
    derOid('1.2.840.113549.1.9.5'),
    derSet(derUtcTime(signingDate))
  );
  const attrMessageDigest = derSeq(
    derOid('1.2.840.113549.1.9.4'),
    derSet(derOctetString(documentDigest))
  );

  const attrsList: Uint8Array[] = [attrContentType, attrSigningTime, attrMessageDigest];

  // Mandatory ETSI EN 319 142 / RFC 5035 signingCertificateV2 (`1.2.840.113549.1.9.16.2.47`) for PAdES-B
  if (isPadesBaseline) {
    const certSha256 = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(certDer)));
    // ESSCertIDv2 ::= SEQUENCE { hashAlgorithm DEFAULT sha256, certHash OCTET STRING, issuerSerial OPTIONAL }
    const issuerSerial = derSeq(derSeq(derNode(0xa4, issuerRaw)), serialRaw);
    const essCertIdV2 = derSeq(derOctetString(certSha256), issuerSerial);
    const signingCertV2Val = derSeq(derSeq(essCertIdV2));
    attrsList.push(derSeq(derOid('1.2.840.113549.1.9.16.2.47'), derSet(signingCertV2Val)));
  }

  // Strict DER SET OF sorting per X.690 §11.6 & RFC 5652 §5.4
  const sortedAttrs = attrsList.sort(compareDerBytesLex);
  const signedAttrsForHash = derSet(...sortedAttrs);
  const signedAttrsImplicit0 = derNode(0xa0, concatDer(...sortedAttrs));

  const rawSig = new Uint8Array(
    await crypto.subtle.sign(
      keyAlgorithm === 'RSA' ? 'RSASSA-PKCS1-v1_5' : { name: 'ECDSA', hash: hashAlg },
      privateKey,
      new Uint8Array(signedAttrsForHash)
    )
  );
  const signatureBytes = keyAlgorithm === 'RSA' ? rawSig : ecdsaP1363ToDer(rawSig);

  // Optional RFC 3161 Timestamp Token in unsignedAttrs (`1.2.840.113549.1.9.16.2.14`)
  let unsignedAttrsImplicit1: Uint8Array | null = null;
  if (tsaUrl && tsaUrl.trim()) {
    const tstDer = await requestRfc3161TimestampToken(tsaUrl.trim(), signatureBytes);
    const tsAttr = derSeq(derOid('1.2.840.113549.1.9.16.2.14'), derSet(tstDer));
    unsignedAttrsImplicit1 = derNode(0xa1, tsAttr);
  }

  const signerInfoParts: Uint8Array[] = [
    derSmallInt(1), // version 1
    derSeq(issuerRaw, serialRaw), // IssuerAndSerialNumber
    digestAlgId,
    signedAttrsImplicit0,
    sigAlgId,
    derOctetString(signatureBytes),
  ];
  if (unsignedAttrsImplicit1) {
    signerInfoParts.push(unsignedAttrsImplicit1);
  }
  const signerInfo = derSeq(...signerInfoParts);

  // Embed full certificate chain (Leaf + Intermediate + Root CA) in CMS SignedData.certificates [0]
  const allCertsDer = concatDer(certDer, ...chainDers);

  const signedData = derSeq(
    derSmallInt(1),
    derSet(digestAlgId),
    derSeq(derOid('1.2.840.113549.1.7.1')),
    derNode(0xa0, allCertsDer),
    derSet(signerInfo)
  );

  return derSeq(derOid('1.2.840.113549.1.7.2'), derNode(0xa0, signedData));
}

function formatPdfDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/* ============================================================================
 * Shared PDF /Sig Placeholder Preparer (Used by Software Keys AND Smart Cards!)
 * ========================================================================== */
const SIGNATURE_PLACEHOLDER_HEX_LEN = 24576; // 12 KB DER capacity (supports full Gov CA chain + RFC 3161 TSA)

async function preparePdfWithSignaturePlaceholder(params: {
  sourceBytes: Uint8Array;
  opts: DigitalSignOptions;
  signerDisplayName: string;
  issuerDisplayName?: string;
  fingerprintPreview?: string;
  subFilter: 'ETSI.CAdES.detached' | 'adbe.pkcs7.detached';
  signingDate: Date;
  sealHeadline?: string;
}): Promise<PreparedExternalSigningSession> {
  const {
    sourceBytes,
    opts,
    signerDisplayName,
    issuerDisplayName,
    fingerprintPreview,
    subFilter,
    signingDate,
    sealHeadline,
  } = params;

  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const pageIdx = Math.max(0, Math.min(doc.getPageCount() - 1, opts.pageIndex));
  const page = doc.getPage(pageIdx);
  const { width: pageW, height: pageH } = page.getSize();

  const rectW = (opts.widthPercent / 100) * pageW;
  const rectH = (opts.heightPercent / 100) * pageH;
  const rectX = (opts.xPercent / 100) * pageW;
  const rectY = Math.max(0, pageH - (opts.yPercent / 100) * pageH - rectH);

  if (opts.visibleSeal) {
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const isGovStyle = opts.visualSealStyle === 'government' || subFilter === 'ETSI.CAdES.detached';

    page.drawRectangle({
      x: rectX,
      y: rectY,
      width: rectW,
      height: rectH,
      color: isGovStyle ? rgb(0.95, 0.96, 0.99) : rgb(0.95, 0.98, 0.96),
      borderColor: isGovStyle ? rgb(0.24, 0.28, 0.64) : rgb(0.06, 0.62, 0.42),
      borderWidth: 1.4,
    });

    const cleanAscii = (s: string) => s.replace(/[^\x20-\x7e]/g, '');
    const headline =
      sealHeadline ||
      (subFilter === 'ETSI.CAdES.detached'
        ? 'QUALIFIED / PADES-B DIGITAL SIGNATURE'
        : 'DIGITALLY SIGNED (PKCS#7 / X.509)');

    page.drawText(cleanAscii(headline), {
      x: rectX + 8,
      y: rectY + rectH - 13,
      size: 7.2,
      font: fontBold,
      color: isGovStyle ? rgb(0.18, 0.22, 0.56) : rgb(0.04, 0.47, 0.32),
    });
    page.drawText(cleanAscii(`Signer: ${signerDisplayName}`), {
      x: rectX + 8,
      y: rectY + rectH - 25,
      size: 8.8,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });
    if (issuerDisplayName) {
      page.drawText(cleanAscii(`CA: ${issuerDisplayName}`).slice(0, 52), {
        x: rectX + 8,
        y: rectY + rectH - 35,
        size: 6.8,
        font: fontReg,
        color: rgb(0.22, 0.25, 0.36),
      });
    } else if (opts.reason.trim()) {
      page.drawText(cleanAscii(`Reason: ${opts.reason.trim()}`).slice(0, 52), {
        x: rectX + 8,
        y: rectY + rectH - 36,
        size: 7.2,
        font: fontReg,
        color: rgb(0.2, 0.25, 0.33),
      });
    }
    page.drawText(
      cleanAscii(
        `UTC: ${signingDate.toISOString().replace('T', ' ').slice(0, 19)}Z${
          opts.location.trim() ? ` | ${opts.location.trim()}` : ''
        }`
      ).slice(0, 56),
      {
        x: rectX + 8,
        y: rectY + rectH - 46,
        size: 6.8,
        font: fontReg,
        color: rgb(0.35, 0.4, 0.48),
      }
    );
    if (fingerprintPreview) {
      page.drawText(cleanAscii(`SHA-256 FP: ${fingerprintPreview}`), {
        x: rectX + 8,
        y: rectY + 6,
        size: 6.2,
        font: fontReg,
        color: rgb(0.35, 0.4, 0.48),
      });
    }
  }

  const preSaved = await doc.save({ useObjectStreams: false });
  const sigDoc = await PDFDocument.load(preSaved, { updateMetadata: false });
  const sigPage = sigDoc.getPage(pageIdx);

  const contentsPlaceholder = 'A'.repeat(SIGNATURE_PLACEHOLDER_HEX_LEN);
  const byteRangeSentinel = [0, 999999999, 999999999, 999999999];

  const sigDict = sigDoc.context.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: subFilter,
    ByteRange: byteRangeSentinel,
    Contents: PDFHexString.of(contentsPlaceholder),
    Name: PDFString.of(signerDisplayName),
    Reason: PDFString.of(opts.reason || 'Document Approval'),
    Location: PDFString.of(opts.location || 'Local Workstation'),
    ContactInfo: PDFString.of(opts.contactInfo || ''),
    M: PDFString.of(formatPdfDate(signingDate)),
  });
  const sigRef = sigDoc.context.register(sigDict);

  const widgetDict = sigDoc.context.obj({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Sig',
    Rect: opts.visibleSeal ? [rectX, rectY, rectX + rectW, rectY + rectH] : [0, 0, 0, 0],
    V: sigRef,
    T: PDFString.of(`LocalPDF_Sig_${Date.now()}`),
    F: 132,
    P: sigPage.ref,
  });
  const widgetRef = sigDoc.context.register(widgetDict);

  let annots = sigPage.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = sigDoc.context.obj([]);
    sigPage.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(widgetRef);

  const acroForm = sigDoc.context.obj({
    Fields: [widgetRef],
    SigFlags: PDFNumber.of(3),
  });
  sigDoc.catalog.set(PDFName.of('AcroForm'), sigDoc.context.register(acroForm));

  const pdfBuf = await PDFWriter.forContext(sigDoc.context, Infinity).serializeToBuffer();
  const latin1 = new TextDecoder('latin1').decode(pdfBuf);

  const hexNeedle = `<${contentsPlaceholder}>`;
  const contentsStart = latin1.indexOf(hexNeedle);
  if (contentsStart < 0) {
    throw new Error('Could not locate /Contents signature placeholder in serialized PDF.');
  }
  const contentsEnd = contentsStart + hexNeedle.length;

  const brRegex = /\/ByteRange\s*\[\s*0\s+999999999\s+999999999\s+999999999\s*\]/;
  const brMatch = brRegex.exec(latin1);
  if (!brMatch) {
    throw new Error('Could not locate /ByteRange sentinel in serialized PDF.');
  }

  const range0 = 0;
  const len0 = contentsStart;
  const range1 = contentsEnd;
  const len1 = pdfBuf.byteLength - contentsEnd;

  const actualBrStr = `/ByteRange [${range0} ${len0} ${range1} ${len1}]`;
  if (actualBrStr.length > brMatch[0].length) {
    throw new Error('ByteRange string exceeded reserved sentinel width.');
  }
  const paddedBrStr = actualBrStr.padEnd(brMatch[0].length, ' ');
  pdfBuf.set(new TextEncoder().encode(paddedBrStr), brMatch.index);

  const signedRangeBytes = new Uint8Array(len0 + len1);
  signedRangeBytes.set(pdfBuf.subarray(range0, range0 + len0), 0);
  signedRangeBytes.set(pdfBuf.subarray(range1, range1 + len1), len0);

  const [sha256Buf, sha384Buf] = await Promise.all([
    crypto.subtle.digest('SHA-256', signedRangeBytes),
    crypto.subtle.digest('SHA-384', signedRangeBytes),
  ]);

  return {
    preparedPdfBytes: pdfBuf,
    byteRange: [range0, len0, range1, len1],
    contentsStart,
    placeholderHexLength: SIGNATURE_PLACEHOLDER_HEX_LEN,
    signedRangeBytes,
    sha256DigestHex: bytesToHexUpper(new Uint8Array(sha256Buf)),
    sha384DigestHex: bytesToHexUpper(new Uint8Array(sha384Buf)),
    subFilter,
    createdAtIso: signingDate.toISOString(),
  };
}

/**
 * Cryptographically signs a PDF with a software/imported X.509 certificate (`.p12`, `.pfx`, `.pem`,
 * or local identity) using ETSI PAdES-B (`/SubFilter /ETSI.CAdES.detached`) or classic PKCS#7
 * (`/SubFilter /adbe.pkcs7.detached`), RSA or ECDSA, full CA chain embedding & optional RFC 3161 TSA.
 */
export async function signPdfWithCertificate(
  sourceBytes: Uint8Array,
  cert: LocalSigningCertificate,
  opts: DigitalSignOptions
): Promise<Uint8Array> {
  const now = new Date();
  const isPades =
    opts.signatureProfile === 'pades-b' ||
    (opts.signatureProfile === undefined &&
      Boolean(cert.qcStatements?.hasQcCompliance || cert.sourceFormat === 'pkcs12' || cert.sourceFormat === 'gov-test-ca'));
  const subFilter: 'ETSI.CAdES.detached' | 'adbe.pkcs7.detached' = isPades
    ? 'ETSI.CAdES.detached'
    : 'adbe.pkcs7.detached';

  const sealHeadline = cert.qcStatements?.hasQcCompliance
    ? cert.qcStatements.qcType === 'qseal'
      ? 'QUALIFIED ELECTRONIC SEAL (eIDAS / PAdES-B)'
      : 'QUALIFIED ELECTRONIC SIGNATURE (eIDAS / PAdES-B)'
    : isPades
      ? 'ETSI PAdES-B DIGITAL SIGNATURE'
      : 'DIGITALLY SIGNED (PKCS#7 / X.509)';

  const session = await preparePdfWithSignaturePlaceholder({
    sourceBytes,
    opts,
    signerDisplayName: cert.commonName,
    issuerDisplayName: cert.issuerCommonName || cert.issuerOrganization,
    fingerprintPreview: cert.fingerprintSha256,
    subFilter,
    signingDate: now,
    sealHeadline,
  });

  const cmsDer = await buildCmsDetachedDer({
    cert,
    signedRangeBytes: session.signedRangeBytes,
    signingDate: now,
    isPadesBaseline: isPades,
    tsaUrl: opts.tsaUrl,
  });

  return finalizeExternalCmsSignature(session, cmsDer);
}

/**
 * Step 1 of Two-Step Hardware Smart-Card / USB e-İmza Token Signing:
 * Prepares the PDF with locked `/ByteRange` and reserved 12 KB `/Contents` slot, returning the
 * exact `signedRangeBytes` & SHA-256/SHA-384 hashes to pass to any external QSCD / AKİS /
 * OpenSC / D-Trust / PIV-CAC signing middleware.
 */
export async function prepareExternalPdfSigningSession(
  sourceBytes: Uint8Array,
  opts: DigitalSignOptions & { signerLabel: string; authorityLabel?: string }
): Promise<PreparedExternalSigningSession> {
  const subFilter: 'ETSI.CAdES.detached' | 'adbe.pkcs7.detached' =
    opts.signatureProfile === 'pkcs7' ? 'adbe.pkcs7.detached' : 'ETSI.CAdES.detached';
  return preparePdfWithSignaturePlaceholder({
    sourceBytes,
    opts: { ...opts, visualSealStyle: 'government' },
    signerDisplayName: opts.signerLabel.trim() || 'Hardware Smart-Card Signer',
    issuerDisplayName: opts.authorityLabel?.trim() || 'External QSCD / Government Smart Card',
    subFilter,
    signingDate: new Date(),
    sealHeadline: 'HARDWARE SMART-CARD / QES SIGNATURE (PAdES)',
  });
}

/**
 * Step 2 of Two-Step Hardware Smart-Card / USB Token Signing:
 * Accepts raw DER `.p7s`/`.sig`/`.der`, PEM `-----BEGIN PKCS7/CMS-----`, or hex CMS `SignedData`
 * produced by an external government smart card / USB token and injects it cleanly into `/Contents`.
 */
export function finalizeExternalCmsSignature(
  session: PreparedExternalSigningSession,
  cmsPayload: Uint8Array | string
): Uint8Array {
  let cmsDer: Uint8Array;
  if (typeof cmsPayload === 'string') {
    const trimmed = cmsPayload.trim();
    if (/-----BEGIN\s+(PKCS7|CMS)-----/i.test(trimmed)) {
      cmsDer = base64ToBytes(trimmed);
    } else if (/^[0-9a-fA-F\s]+$/.test(trimmed)) {
      cmsDer = hexToBytes(trimmed);
    } else {
      cmsDer = base64ToBytes(trimmed);
    }
  } else {
    // Check if binary file was actually ASCII PEM `.p7s`
    const head = new TextDecoder('latin1').decode(cmsPayload.subarray(0, 32));
    if (head.includes('-----BEGIN')) {
      cmsDer = base64ToBytes(new TextDecoder('latin1').decode(cmsPayload));
    } else {
      cmsDer = cmsPayload;
    }
  }

  // Validate ASN.1 ContentInfo before injecting
  const root = parseAsn1Node(cmsDer, 0);
  if (root.tag !== 0x30 || root.children.length < 2) {
    throw new Error('External signature file is not a valid ASN.1 DER CMS / PKCS#7 SignedData (.p7s).');
  }

  const cmsHex = bytesToHexUpper(cmsDer);
  if (cmsHex.length > session.placeholderHexLength) {
    throw new Error(
      `CMS signature (${Math.ceil(cmsHex.length / 2)} B) exceeds reserved /Contents slot (${
        session.placeholderHexLength / 2
      } B).`
    );
  }

  const outBytes = new Uint8Array(session.preparedPdfBytes);
  const finalHexField = `<${cmsHex.padEnd(session.placeholderHexLength, '0')}>`;
  outBytes.set(new TextEncoder().encode(finalHexField), session.contentsStart);
  return outBytes;
}

/* ============================================================================
 * Full Cryptographic PDF Signature Verification (PAdES + PKCS#7 + Gov Root CAs)
 * ========================================================================== */
export async function verifyPdfDigitalSignatures(
  bytes: Uint8Array,
  extraTrustedRoots: TrustedRootCaEntry[] = []
): Promise<VerifiedPdfSignatureInfo[]> {
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const sigInfos: VerifiedPdfSignatureInfo[] = [];

  // Hydrate encrypted local cert & trusted gov root caches if unlocked
  try {
    if (cachedCertificates.length === 0) {
      await loadLocalCertificatesAsync();
    }
  } catch {
    // Vault may be locked — verification still verifies embedded chains & extraTrustedRoots!
  }
  try {
    if (cachedTrustedRootCas.length === 0) {
      await loadTrustedRootCasAsync();
    }
  } catch {
    // ignore if locked
  }

  const trustedFingerprints = new Set<string>();
  for (const localCert of cachedCertificates) {
    if (localCert.fingerprintSha256) {
      trustedFingerprints.add(localCert.fingerprintSha256.toUpperCase());
    }
  }

  const combinedRoots = [...cachedTrustedRootCas, ...extraTrustedRoots];
  const trustedRootCaAnchors: TrustedRootCaAnchor[] = [];
  const seenFp = new Set<string>();
  for (const root of combinedRoots) {
    if (!root.certDerBase64 || seenFp.has(root.fingerprintSha256)) continue;
    seenFp.add(root.fingerprintSha256);
    try {
      trustedRootCaAnchors.push({
        label: root.label,
        authorityCategory: root.authorityCategory,
        certDer: base64ToBytes(root.certDerBase64),
      });
    } catch {
      // skip corrupt base64
    }
  }

  const brGlobal = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  let m: RegExpExecArray | null;

  while ((m = brGlobal.exec(latin1)) !== null) {
    const r0 = parseInt(m[1], 10);
    const l0 = parseInt(m[2], 10);
    const r1 = parseInt(m[3], 10);
    const l1 = parseInt(m[4], 10);

    const preSlice = latin1.slice(Math.max(0, m.index - 800), Math.min(latin1.length, m.index + 500));
    const postSlice = r1 > m.index ? latin1.slice(r1, Math.min(latin1.length, r1 + 1200)) : '';
    const sliceStr = `${preSlice}\n${postSlice}`;

    const readStrField = (key: string) => {
      const parenMatch = sliceStr.match(new RegExp(`\\/${key}\\s*\\(([^)]*)\\)`));
      if (parenMatch) return parenMatch[1];
      const hexMatch = sliceStr.match(new RegExp(`\\/${key}\\s*<([0-9A-Fa-f\\s]+)>`));
      if (hexMatch) {
        const cleanHex = hexMatch[1].replace(/\s+/g, '');
        const out: number[] = [];
        for (let i = 0; i + 1 < cleanHex.length; i += 2) {
          out.push(parseInt(cleanHex.slice(i, i + 2), 16));
        }
        if (out.length >= 2 && out[0] === 0xfe && out[1] === 0xff) {
          let s = '';
          for (let i = 2; i + 1 < out.length; i += 2) {
            s += String.fromCharCode((out[i] << 8) | out[i + 1]);
          }
          return s;
        }
        return new TextDecoder('latin1').decode(new Uint8Array(out));
      }
      return '';
    };
    const subFilter =
      sliceStr.match(/\/SubFilter\s*\/([A-Za-z0-9._-]+)/)?.[1] || 'adbe.pkcs7.detached';

    const boundsValid = r0 === 0 && l0 > 0 && r1 > l0 && r1 + l1 <= bytes.byteLength;
    const coversEntire = r0 === 0 && r1 + l1 === bytes.byteLength;

    const cmsResult = await verifyCmsPkcs7DetachedSignature({
      pdfBytes: bytes,
      byteRange: [r0, l0, r1, l1],
      boundsValid,
      coversEntireDocument: coversEntire,
      subFilter,
      trustedFingerprintsSha256: trustedFingerprints,
      trustedRootCaAnchors,
    });

    const digestPreview = cmsResult.computedDigestHex
      ? cmsResult.computedDigestHex.slice(0, 16)
      : 'Invalid Range';

    sigInfos.push({
      signerName:
        readStrField('Name') ||
        cmsResult.certificate?.subjectCommonName ||
        'Embedded X.509 Signer',
      reason: readStrField('Reason') || 'Signed Document',
      location: readStrField('Location') || '',
      signingTime: readStrField('M') || cmsResult.cmsSigningTimeIso || '',
      subFilter,
      byteRangeValid: boundsValid,
      coversEntireDocument: coversEntire,
      digestHexPreview: digestPreview,
      ...cmsResult,
    });
  }

  return sigInfos;
}
