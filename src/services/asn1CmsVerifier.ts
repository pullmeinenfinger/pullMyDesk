import type {
  CertificateTrustStatus,
  ParsedX509CertSummary,
  QualifiedCertificateStatements,
  SignatureVerificationStatus,
} from '../types/pdf';

/* ============================================================================
 * Pure-TS ASN.1 BER / DER Decoder (Definite & Indefinite Length)
 * ========================================================================== */
export interface Asn1Node {
  tag: number;
  tagClass: number; // 0=Universal, 1=Application, 2=Context-Specific, 3=Private
  isConstructed: boolean;
  tagNumber: number;
  headerStart: number;
  contentStart: number;
  contentEnd: number;
  end: number;
  indefinite: boolean;
  rawBytes: Uint8Array;
  valueBytes: Uint8Array;
  children: Asn1Node[];
}

export function parseAsn1Node(
  bytes: Uint8Array,
  offset = 0,
  maxEnd = bytes.length,
  depth = 0
): Asn1Node {
  if (depth > 36) {
    throw new Error('ASN.1 nesting depth limit exceeded');
  }
  if (offset >= maxEnd) {
    throw new Error(`ASN.1 unexpected end of input at offset ${offset}`);
  }

  const headerStart = offset;
  let pos = offset;
  const firstTag = bytes[pos++];
  const tagClass = (firstTag >> 6) & 0x03;
  const isConstructed = (firstTag & 0x20) !== 0;
  let tagNumber = firstTag & 0x1f;

  // High-tag-number form
  if (tagNumber === 0x1f) {
    tagNumber = 0;
    let guard = 0;
    while (pos < maxEnd && guard < 6) {
      const b = bytes[pos++];
      tagNumber = (tagNumber << 7) | (b & 0x7f);
      guard++;
      if ((b & 0x80) === 0) break;
    }
  }

  if (pos >= maxEnd) {
    throw new Error('ASN.1 truncated before length octet');
  }

  const lenByte = bytes[pos++];
  let indefinite = false;
  let contentStart = pos;
  let contentEnd = pos;
  let end = pos;
  const children: Asn1Node[] = [];

  if (lenByte < 0x80) {
    contentStart = pos;
    contentEnd = pos + lenByte;
    if (contentEnd > maxEnd) {
      throw new Error('ASN.1 definite short length exceeds buffer bounds');
    }
    end = contentEnd;
    if (isConstructed) {
      let childPos = contentStart;
      while (childPos < contentEnd) {
        const child = parseAsn1Node(bytes, childPos, contentEnd, depth + 1);
        children.push(child);
        childPos = child.end;
      }
    }
  } else if (lenByte === 0x80) {
    // BER Indefinite Length (used by some Adobe / BouncyCastle PKCS#7 streams)
    if (!isConstructed) {
      throw new Error('ASN.1 indefinite length on primitive tag');
    }
    indefinite = true;
    contentStart = pos;
    let childPos = contentStart;
    while (childPos + 1 < maxEnd) {
      if (bytes[childPos] === 0x00 && bytes[childPos + 1] === 0x00) {
        contentEnd = childPos;
        end = childPos + 2;
        break;
      }
      const child = parseAsn1Node(bytes, childPos, maxEnd, depth + 1);
      children.push(child);
      childPos = child.end;
    }
    if (end === pos) {
      throw new Error('ASN.1 indefinite length missing EOC terminator');
    }
  } else {
    const numOctets = lenByte & 0x7f;
    if (numOctets === 0 || numOctets > 4 || pos + numOctets > maxEnd) {
      throw new Error(`ASN.1 unsupported length octet count: ${numOctets}`);
    }
    let length = 0;
    for (let i = 0; i < numOctets; i++) {
      length = length * 256 + bytes[pos++];
    }
    contentStart = pos;
    contentEnd = pos + length;
    if (contentEnd > maxEnd) {
      throw new Error('ASN.1 definite long length exceeds buffer bounds');
    }
    end = contentEnd;
    if (isConstructed) {
      let childPos = contentStart;
      while (childPos < contentEnd) {
        const child = parseAsn1Node(bytes, childPos, contentEnd, depth + 1);
        children.push(child);
        childPos = child.end;
      }
    }
  }

  return {
    tag: firstTag,
    tagClass,
    isConstructed,
    tagNumber,
    headerStart,
    contentStart,
    contentEnd,
    end,
    indefinite,
    rawBytes: bytes.subarray(headerStart, end),
    valueBytes: bytes.subarray(contentStart, contentEnd),
    children,
  };
}

function derLengthBytes(length: number): Uint8Array {
  if (length < 128) return new Uint8Array([length]);
  const out: number[] = [];
  let n = length;
  while (n > 0) {
    out.unshift(n & 0xff);
    n = Math.floor(n / 256);
  }
  return new Uint8Array([0x80 | out.length, ...out]);
}

function derWrap(tag: number, content: Uint8Array): Uint8Array {
  const len = derLengthBytes(content.length);
  const out = new Uint8Array(1 + len.length + content.length);
  out[0] = tag;
  out.set(len, 1);
  out.set(content, 1 + len.length);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function bytesToHexUpper(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

export function decodeOid(valueBytes: Uint8Array): string {
  if (valueBytes.length === 0) return '';
  const first = valueBytes[0];
  const arcs: number[] = [Math.floor(first / 40), first % 40];
  let acc = 0;
  for (let i = 1; i < valueBytes.length; i++) {
    const b = valueBytes[i];
    acc = acc * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) {
      arcs.push(acc);
      acc = 0;
    }
  }
  return arcs.join('.');
}

function decodeAsn1String(node: Asn1Node): string {
  const b = node.valueBytes;
  if (node.tag === 0x1e) {
    // BMPString (UCS-2 Big Endian)
    let out = '';
    for (let i = 0; i + 1 < b.length; i += 2) {
      out += String.fromCharCode((b[i] << 8) | b[i + 1]);
    }
    return out;
  }
  if (node.tag === 0x0c) {
    return new TextDecoder('utf-8', { fatal: false }).decode(b);
  }
  return new TextDecoder('latin1').decode(b);
}

function decodeAsn1Time(node: Asn1Node): Date | null {
  const raw = new TextDecoder('latin1').decode(node.valueBytes).trim();
  if (node.tag === 0x17) {
    // UTCTime: YYMMDDHHMM[SS]Z
    const m = raw.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/);
    if (!m) return null;
    const yy = parseInt(m[1], 10);
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    return new Date(
      Date.UTC(
        year,
        parseInt(m[2], 10) - 1,
        parseInt(m[3], 10),
        parseInt(m[4], 10),
        parseInt(m[5], 10),
        m[6] ? parseInt(m[6], 10) : 0
      )
    );
  }
  if (node.tag === 0x18) {
    // GeneralizedTime: YYYYMMDDHHMMSS[.fff]Z
    const m = raw.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.\d+)?Z$/);
    if (!m) return null;
    return new Date(
      Date.UTC(
        parseInt(m[1], 10),
        parseInt(m[2], 10) - 1,
        parseInt(m[3], 10),
        parseInt(m[4], 10),
        parseInt(m[5], 10),
        parseInt(m[6], 10)
      )
    );
  }
  return null;
}

function decodeIntegerHex(valueBytes: Uint8Array): string {
  let start = 0;
  while (start < valueBytes.length - 1 && valueBytes[start] === 0) start++;
  return bytesToHexUpper(valueBytes.subarray(start));
}

function decodeSmallInteger(valueBytes: Uint8Array): number {
  let val = 0;
  for (let i = 0; i < valueBytes.length; i++) {
    val = val * 256 + valueBytes[i];
  }
  return val;
}

function decodeBitStringPayload(node: Asn1Node): Uint8Array {
  if (node.valueBytes.length <= 1) return new Uint8Array(0);
  // Byte 0 is number of unused trailing bits (usually 0)
  return node.valueBytes.subarray(1);
}

/**
 * Reassembles primitive or constructed BER OCTET STRING (tag 0x04 or 0x24).
 */
function extractOctetStringBytes(node: Asn1Node): Uint8Array {
  if (!node.isConstructed) return node.valueBytes;
  return concatBytes(node.children.map((c) => extractOctetStringBytes(c)));
}

/* ============================================================================
 * OID Registries for X.500 DN, Digest, Signature & Public Key Algorithms
 * ========================================================================== */
const DN_ATTR_OIDS: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '1.2.840.113549.1.9.1': 'E',
  '2.5.4.5': 'SERIALNUMBER',
};

type WebCryptoHashName = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

const DIGEST_OID_MAP: Record<string, WebCryptoHashName> = {
  '1.3.14.3.2.26': 'SHA-1',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
};

const EC_CURVE_OID_MAP: Record<string, { namedCurve: 'P-256' | 'P-384' | 'P-521'; coordBytes: number }> = {
  '1.2.840.10045.3.1.7': { namedCurve: 'P-256', coordBytes: 32 },
  '1.3.132.0.34': { namedCurve: 'P-384', coordBytes: 48 },
  '1.3.132.0.35': { namedCurve: 'P-521', coordBytes: 66 },
};

const SIG_ALG_LABELS: Record<string, string> = {
  '1.2.840.113549.1.1.1': 'RSA PKCS#1 v1.5',
  '1.2.840.113549.1.1.5': 'SHA-1 with RSA',
  '1.2.840.113549.1.1.11': 'SHA-256 with RSA',
  '1.2.840.113549.1.1.12': 'SHA-384 with RSA',
  '1.2.840.113549.1.1.13': 'SHA-512 with RSA',
  '1.2.840.113549.1.1.10': 'RSA-PSS',
  '1.2.840.10045.2.1': 'ECDSA',
  '1.2.840.10045.4.1': 'SHA-1 with ECDSA',
  '1.2.840.10045.4.3.2': 'SHA-256 with ECDSA',
  '1.2.840.10045.4.3.3': 'SHA-384 with ECDSA',
  '1.2.840.10045.4.3.4': 'SHA-512 with ECDSA',
};

function parseX500Name(nameNode: Asn1Node): {
  attrs: Record<string, string>;
  formatted: string;
} {
  const attrs: Record<string, string> = {};
  const parts: string[] = [];
  for (const rdnSet of nameNode.children) {
    for (const atv of rdnSet.children) {
      if (atv.children.length < 2) continue;
      const oid = decodeOid(atv.children[0].valueBytes);
      const val = decodeAsn1String(atv.children[1]).trim();
      const label = DN_ATTR_OIDS[oid] || oid;
      if (!attrs[label]) attrs[label] = val;
      parts.push(`${label}=${val}`);
    }
  }
  return { attrs, formatted: parts.join(', ') };
}

/* ============================================================================
 * X.509 Certificate DER Parser & Public Key Cryptographic Verifier
 * ========================================================================== */
export interface ParsedX509Certificate {
  rawDer: Uint8Array;
  tbsRawBytes: Uint8Array;
  serialHex: string;
  rawSerialNodeBytes: Uint8Array;
  rawIssuerBytes: Uint8Array;
  rawSubjectBytes: Uint8Array;
  subjectAttrs: Record<string, string>;
  subjectDn: string;
  issuerAttrs: Record<string, string>;
  issuerDn: string;
  validFrom: Date | null;
  validTo: Date | null;
  spkiDer: Uint8Array;
  publicKeyAlgOid: string;
  publicKeyParamOid: string;
  publicKeyLabel: string;
  certSigAlgOid: string;
  certSigAlgNode: Asn1Node;
  certSignatureBytes: Uint8Array;
  subjectKeyIdentifier: Uint8Array | null;
  isSelfSigned: boolean;
  fingerprintSha256: string;
  qcStatements: QualifiedCertificateStatements;
  keyUsageLabels: string[];
  extendedKeyUsageLabels: string[];
  governmentAuthorityHint?: string;
}

const EKU_OID_LABELS: Record<string, string> = {
  '1.3.6.1.5.5.7.3.1': 'Server Auth',
  '1.3.6.1.5.5.7.3.2': 'Client Auth',
  '1.3.6.1.5.5.7.3.3': 'Code Signing',
  '1.3.6.1.5.5.7.3.4': 'Email Protection',
  '1.3.6.1.5.5.7.3.8': 'RFC 3161 Timestamping',
  '1.3.6.1.5.5.7.3.9': 'OCSP Signing',
  '1.3.6.1.4.1.311.10.3.12': 'Document Signing',
  '1.2.840.113583.1.1.5': 'Adobe Authentic Documents Trust',
  '1.3.6.1.4.1.311.20.2.2': 'Smart Card Logon',
  '1.3.6.1.5.2.3.4': 'PKINIT Client Auth',
};

const KEY_USAGE_BIT_NAMES = [
  'Digital Signature',
  'Content Commitment (Non-Repudiation)',
  'Key Encipherment',
  'Data Encipherment',
  'Key Agreement',
  'Certificate Sign',
  'CRL Sign',
  'Encipher Only',
  'Decipher Only',
];

export function detectGovernmentAuthorityHint(
  issuerDn: string,
  subjectDn: string,
  qc: QualifiedCertificateStatements
): string | undefined {
  const hay = `${issuerDn} ${subjectDn}`.toLowerCase();
  if (/kamu\s*sm|tubitak|tübitak|mali\s*mühür|mali\s*muhur|e-guven|e-güven|e-tugra|e-tuğra|turktrust|türktrust|uyap|btk/.test(hay)) {
    return hay.includes('mali') ? 'TR · Mali Mühür / Kamu SM (5070)' : 'TR · e-İmza / BTK Qualified CA (5070)';
  }
  if (/d-trust|bundesdruckerei|telesec|t-systems|bundesnotarkammer|datev|elster|finanzverwaltung|bnetza|bsi/.test(hay)) {
    return 'DE · German eIDAS / Gov Qualified CA';
  }
  if (/a-trust|swisssign|quovadis|fnmt|certigna|chambersign|anssi|infocert|aruba|eidas|qtsp/.test(hay)) {
    return 'EU · eIDAS Qualified Trust Service Provider';
  }
  if (/federal\s*common\s*policy|federal\s*bridge|u\.s\.\s*government|dod\s*root|piv|cac|fpki/.test(hay)) {
    return 'US · Federal PKI / PIV-CAC Government CA';
  }
  if (/gov\.uk|hmrc|cabinet\s*office/.test(hay)) {
    return 'UK · Government PKI Authority';
  }
  if (qc.hasQcCompliance) {
    if (qc.qcType === 'qseal') return 'eIDAS Qualified Electronic Seal (QSeal)';
    if (qc.hasQcSscd) return 'eIDAS Qualified Signature (QES / Hardware QSCD)';
    return 'eIDAS Qualified Electronic Signature (QES)';
  }
  return undefined;
}

function inspectPublicKeyLabel(spkiNode: Asn1Node): {
  algOid: string;
  paramOid: string;
  label: string;
} {
  const algSeq = spkiNode.children[0];
  const keyBitStr = spkiNode.children[1];
  const algOid = algSeq?.children[0] ? decodeOid(algSeq.children[0].valueBytes) : '';
  const paramOid =
    algSeq?.children[1] && algSeq.children[1].tag === 0x06
      ? decodeOid(algSeq.children[1].valueBytes)
      : '';

  if (algOid === '1.2.840.113549.1.1.1' || algOid === '1.2.840.113549.1.1.10') {
    let bits = 0;
    try {
      if (keyBitStr) {
        const inner = parseAsn1Node(decodeBitStringPayload(keyBitStr), 0);
        const modNode = inner.children[0];
        if (modNode && modNode.tag === 0x02) {
          let start = 0;
          while (start < modNode.valueBytes.length - 1 && modNode.valueBytes[start] === 0) start++;
          const mod = modNode.valueBytes.subarray(start);
          if (mod.length > 0 && mod[0] > 0) {
            bits = (mod.length - 1) * 8 + Math.floor(Math.log2(mod[0])) + 1;
          }
        }
      }
    } catch {
      bits = 0;
    }
    return {
      algOid,
      paramOid,
      label: bits > 0 ? `RSA ${bits}-bit` : 'RSA',
    };
  }

  if (algOid === '1.2.840.10045.2.1') {
    const curve = EC_CURVE_OID_MAP[paramOid];
    return {
      algOid,
      paramOid,
      label: curve ? `ECDSA ${curve.namedCurve}` : 'ECDSA',
    };
  }

  return { algOid, paramOid, label: algOid || 'Unknown Public Key' };
}

export async function parseX509CertificateDer(
  certDer: Uint8Array
): Promise<ParsedX509Certificate> {
  const root = parseAsn1Node(certDer, 0);
  if (root.tag !== 0x30 || root.children.length < 3) {
    throw new Error('Invalid X.509 Certificate ASN.1 structure');
  }

  const tbs = root.children[0];
  const sigAlgNode = root.children[1];
  const sigBitStr = root.children[2];

  if (tbs.tag !== 0x30 || tbs.children.length < 6) {
    throw new Error('Invalid TBSCertificate structure');
  }

  let cursor = 0;
  // Optional [0] EXPLICIT version
  if (tbs.children[cursor]?.tag === 0xa0) {
    cursor++;
  }

  const serialNode = tbs.children[cursor++];
  cursor++; // tbs.signature AlgorithmIdentifier
  const issuerNode = tbs.children[cursor++];
  const validityNode = tbs.children[cursor++];
  const subjectNode = tbs.children[cursor++];
  const spkiNode = tbs.children[cursor++];

  if (!serialNode || !issuerNode || !validityNode || !subjectNode || !spkiNode) {
    throw new Error('Truncated TBSCertificate fields');
  }

  const issuerParsed = parseX500Name(issuerNode);
  const subjectParsed = parseX500Name(subjectNode);
  const validFrom = validityNode.children[0] ? decodeAsn1Time(validityNode.children[0]) : null;
  const validTo = validityNode.children[1] ? decodeAsn1Time(validityNode.children[1]) : null;
  const pubInfo = inspectPublicKeyLabel(spkiNode);

  // Extract X.509 v3 extensions: SKI, KeyUsage, ExtendedKeyUsage, CertificatePolicies & eIDAS qcStatements
  let ski: Uint8Array | null = null;
  const keyUsageLabels: string[] = [];
  const extendedKeyUsageLabels: string[] = [];
  const policyOids: string[] = [];
  let hasQcCompliance = false;
  let hasQcSscd = false;
  let qcType: 'qes' | 'qseal' | 'qwac' | 'none' = 'none';
  let isNonRepudiationKeyUsage = false;

  for (let i = cursor; i < tbs.children.length; i++) {
    const opt = tbs.children[i];
    if (opt.tag === 0xa3 && opt.children[0]?.tag === 0x30) {
      for (const ext of opt.children[0].children) {
        if (ext.children.length < 2) continue;
        const extOid = decodeOid(ext.children[0].valueBytes);
        const oct = ext.children[ext.children.length - 1];
        if (oct.tag !== 0x04) continue;

        if (extOid === '2.5.29.14') {
          try {
            const inner = parseAsn1Node(oct.valueBytes, 0);
            ski = inner.tag === 0x04 ? inner.valueBytes : oct.valueBytes;
          } catch {
            ski = oct.valueBytes;
          }
        } else if (extOid === '2.5.29.15') {
          // KeyUsage BIT STRING
          try {
            const kuNode = parseAsn1Node(oct.valueBytes, 0);
            if (kuNode.tag === 0x03 && kuNode.valueBytes.length >= 2) {
              const unused = kuNode.valueBytes[0];
              const totalBits = (kuNode.valueBytes.length - 1) * 8 - unused;
              for (let bit = 0; bit < Math.min(totalBits, KEY_USAGE_BIT_NAMES.length); bit++) {
                const byteVal = kuNode.valueBytes[1 + (bit >> 3)];
                const isSet = ((byteVal >> (7 - (bit & 7))) & 1) === 1;
                if (isSet) {
                  keyUsageLabels.push(KEY_USAGE_BIT_NAMES[bit]);
                  if (bit === 1) isNonRepudiationKeyUsage = true;
                }
              }
            }
          } catch {
            // ignore malformed KeyUsage
          }
        } else if (extOid === '2.5.29.37') {
          // ExtendedKeyUsage SEQUENCE OF OID
          try {
            const ekuSeq = parseAsn1Node(oct.valueBytes, 0);
            for (const oidNode of ekuSeq.children) {
              if (oidNode.tag === 0x06) {
                const oid = decodeOid(oidNode.valueBytes);
                extendedKeyUsageLabels.push(EKU_OID_LABELS[oid] || oid);
              }
            }
          } catch {
            // ignore malformed EKU
          }
        } else if (extOid === '2.5.29.32') {
          // CertificatePolicies SEQUENCE OF PolicyInformation
          try {
            const polSeq = parseAsn1Node(oct.valueBytes, 0);
            for (const polInfo of polSeq.children) {
              if (polInfo.tag === 0x30 && polInfo.children[0]?.tag === 0x06) {
                const pOid = decodeOid(polInfo.children[0].valueBytes);
                policyOids.push(pOid);
                // ETSI EN 319 411-2 QCP-n / QCP-l / QCP-n-qscd / QCP-l-qscd policy OIDs
                if (pOid.startsWith('0.4.0.194112.1.')) {
                  hasQcCompliance = true;
                  if (pOid === '0.4.0.194112.1.2' || pOid === '0.4.0.194112.1.3') {
                    hasQcSscd = true;
                  }
                  if (pOid === '0.4.0.194112.1.0' || pOid === '0.4.0.194112.1.2') {
                    if (qcType === 'none') qcType = 'qes';
                  } else if (pOid === '0.4.0.194112.1.1' || pOid === '0.4.0.194112.1.3') {
                    if (qcType === 'none') qcType = 'qseal';
                  }
                }
              }
            }
          } catch {
            // ignore malformed CertificatePolicies
          }
        } else if (extOid === '1.3.6.1.5.5.7.1.3') {
          // ETSI EN 319 412 / RFC 3739 qcStatements SEQUENCE OF QCStatement
          try {
            const qcSeq = parseAsn1Node(oct.valueBytes, 0);
            for (const stmt of qcSeq.children) {
              if (stmt.tag !== 0x30 || !stmt.children[0]) continue;
              const stmtOid = decodeOid(stmt.children[0].valueBytes);
              if (stmtOid === '0.4.0.1862.1.1') {
                hasQcCompliance = true;
              } else if (stmtOid === '0.4.0.1862.1.4') {
                hasQcSscd = true;
              } else if (stmtOid === '0.4.0.1862.1.6' && stmt.children[1]) {
                // id-etsi-qcs-QcType: SEQUENCE OF OID
                for (const tNode of stmt.children[1].children) {
                  if (tNode.tag !== 0x06) continue;
                  const tOid = decodeOid(tNode.valueBytes);
                  if (tOid === '0.4.0.1862.1.6.1') qcType = 'qes';
                  else if (tOid === '0.4.0.1862.1.6.2') qcType = 'qseal';
                  else if (tOid === '0.4.0.1862.1.6.3') qcType = 'qwac';
                }
              }
            }
          } catch {
            // ignore malformed qcStatements
          }
        }
      }
    }
  }

  const qcStatements: QualifiedCertificateStatements = {
    hasQcCompliance,
    hasQcSscd,
    qcType,
    isNonRepudiationKeyUsage,
    policyOids,
  };
  const governmentAuthorityHint = detectGovernmentAuthorityHint(
    issuerParsed.formatted,
    subjectParsed.formatted,
    qcStatements
  );

  const exactDer = root.rawBytes;
  const fpDigest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new Uint8Array(exactDer))
  );
  const fingerprintSha256 = Array.from(fpDigest)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(':');

  const certSigAlgOid = sigAlgNode.children[0] ? decodeOid(sigAlgNode.children[0].valueBytes) : '';

  return {
    rawDer: exactDer,
    tbsRawBytes: tbs.rawBytes,
    serialHex: decodeIntegerHex(serialNode.valueBytes),
    rawSerialNodeBytes: serialNode.rawBytes,
    rawIssuerBytes: issuerNode.rawBytes,
    rawSubjectBytes: subjectNode.rawBytes,
    subjectAttrs: subjectParsed.attrs,
    subjectDn: subjectParsed.formatted,
    issuerAttrs: issuerParsed.attrs,
    issuerDn: issuerParsed.formatted,
    validFrom,
    validTo,
    spkiDer: spkiNode.rawBytes,
    publicKeyAlgOid: pubInfo.algOid,
    publicKeyParamOid: pubInfo.paramOid,
    publicKeyLabel: pubInfo.label,
    certSigAlgOid,
    certSigAlgNode: sigAlgNode,
    certSignatureBytes: decodeBitStringPayload(sigBitStr),
    subjectKeyIdentifier: ski,
    isSelfSigned: bytesEqual(issuerNode.rawBytes, subjectNode.rawBytes),
    fingerprintSha256,
    qcStatements,
    keyUsageLabels,
    extendedKeyUsageLabels,
    governmentAuthorityHint,
  };
}

/**
 * Converts ASN.1 DER ECDSA `SEQUENCE { INTEGER r, INTEGER s }` into fixed-width
 * IEEE P1363 `r || s` bytes required by WebCrypto `ECDSA`.
 */
function ecdsaDerToP1363(derSig: Uint8Array, coordBytes: number): Uint8Array | null {
  try {
    const seq = parseAsn1Node(derSig, 0);
    if (seq.tag !== 0x30 || seq.children.length < 2) return null;
    const rRaw = seq.children[0].valueBytes;
    const sRaw = seq.children[1].valueBytes;

    const toFixed = (v: Uint8Array): Uint8Array | null => {
      let start = 0;
      while (start < v.length - 1 && v[start] === 0) start++;
      const trimmed = v.subarray(start);
      if (trimmed.length > coordBytes) return null;
      const out = new Uint8Array(coordBytes);
      out.set(trimmed, coordBytes - trimmed.length);
      return out;
    };

    const r = toFixed(rRaw);
    const s = toFixed(sRaw);
    if (!r || !s) return null;
    return concatBytes([r, s]);
  } catch {
    return null;
  }
}

function parseRsaPssParams(
  algNode: Asn1Node,
  fallbackHash: WebCryptoHashName
): { hash: WebCryptoHashName; saltLength: number } {
  let hash: WebCryptoHashName = fallbackHash;
  let saltLength = hash === 'SHA-256' ? 32 : hash === 'SHA-384' ? 48 : hash === 'SHA-512' ? 64 : 20;
  const paramsSeq = algNode.children[1];
  if (paramsSeq && paramsSeq.tag === 0x30) {
    for (const child of paramsSeq.children) {
      if (child.tag === 0xa0 && child.children[0]?.children[0]) {
        const hOid = decodeOid(child.children[0].children[0].valueBytes);
        if (DIGEST_OID_MAP[hOid]) {
          hash = DIGEST_OID_MAP[hOid];
          saltLength = hash === 'SHA-256' ? 32 : hash === 'SHA-384' ? 48 : hash === 'SHA-512' ? 64 : 20;
        }
      } else if (child.tag === 0xa2 && child.children[0]?.tag === 0x02) {
        saltLength = decodeSmallInteger(child.children[0].valueBytes);
      }
    }
  }
  return { hash, saltLength };
}

/**
 * Performs genuine WebCrypto public-key signature verification using an X.509 certificate's
 * SubjectPublicKeyInfo (`spkiDer`). Supports RSASSA-PKCS1-v1_5, RSA-PSS, and ECDSA (P-256/384/521).
 */
export async function verifySignatureWithSpki(params: {
  cert: ParsedX509Certificate;
  sigAlgOid: string;
  sigAlgNode?: Asn1Node;
  digestHash: WebCryptoHashName;
  signedPayload: Uint8Array;
  signatureBytes: Uint8Array;
}): Promise<{ valid: boolean; algorithmLabel: string }> {
  const { cert, sigAlgOid, sigAlgNode, digestHash, signedPayload, signatureBytes } = params;

  // Determine effective hash (some OIDs encode hash directly, e.g. sha256WithRSAEncryption)
  let effectiveHash: WebCryptoHashName = digestHash;
  if (sigAlgOid === '1.2.840.113549.1.1.5' || sigAlgOid === '1.2.840.10045.4.1') {
    effectiveHash = 'SHA-1';
  } else if (sigAlgOid === '1.2.840.113549.1.1.11' || sigAlgOid === '1.2.840.10045.4.3.2') {
    effectiveHash = 'SHA-256';
  } else if (sigAlgOid === '1.2.840.113549.1.1.12' || sigAlgOid === '1.2.840.10045.4.3.3') {
    effectiveHash = 'SHA-384';
  } else if (sigAlgOid === '1.2.840.113549.1.1.13' || sigAlgOid === '1.2.840.10045.4.3.4') {
    effectiveHash = 'SHA-512';
  }

  try {
    // 1. RSA-PSS
    if (sigAlgOid === '1.2.840.113549.1.1.10') {
      const pss = sigAlgNode
        ? parseRsaPssParams(sigAlgNode, effectiveHash)
        : { hash: effectiveHash, saltLength: 32 };
      const pubKey = await crypto.subtle.importKey(
        'spki',
        new Uint8Array(cert.spkiDer),
        { name: 'RSA-PSS', hash: pss.hash },
        false,
        ['verify']
      );
      const ok = await crypto.subtle.verify(
        { name: 'RSA-PSS', saltLength: pss.saltLength },
        pubKey,
        new Uint8Array(signatureBytes),
        new Uint8Array(signedPayload)
      );
      return { valid: ok, algorithmLabel: `RSA-PSS (${pss.hash})` };
    }

    // 2. ECDSA (P-256 / P-384 / P-521)
    if (
      cert.publicKeyAlgOid === '1.2.840.10045.2.1' ||
      sigAlgOid.startsWith('1.2.840.10045.4.')
    ) {
      const curve = EC_CURVE_OID_MAP[cert.publicKeyParamOid];
      if (!curve) {
        return { valid: false, algorithmLabel: `ECDSA (Unsupported Curve ${cert.publicKeyParamOid})` };
      }
      const p1363 = ecdsaDerToP1363(signatureBytes, curve.coordBytes) ?? signatureBytes;
      const pubKey = await crypto.subtle.importKey(
        'spki',
        new Uint8Array(cert.spkiDer),
        { name: 'ECDSA', namedCurve: curve.namedCurve },
        false,
        ['verify']
      );
      const ok = await crypto.subtle.verify(
        { name: 'ECDSA', hash: effectiveHash },
        pubKey,
        new Uint8Array(p1363),
        new Uint8Array(signedPayload)
      );
      return { valid: ok, algorithmLabel: `ECDSA ${curve.namedCurve} (${effectiveHash})` };
    }

    // 3. RSASSA-PKCS1-v1_5 (Standard PKCS#7 / Adobe / LocalPDF / eIDAS RSA signatures)
    const pubKey = await crypto.subtle.importKey(
      'spki',
      new Uint8Array(cert.spkiDer),
      { name: 'RSASSA-PKCS1-v1_5', hash: effectiveHash },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      pubKey,
      new Uint8Array(signatureBytes),
      new Uint8Array(signedPayload)
    );
    return { valid: ok, algorithmLabel: `RSASSA-PKCS1-v1_5 (${effectiveHash})` };
  } catch {
    return {
      valid: false,
      algorithmLabel: SIG_ALG_LABELS[sigAlgOid] || sigAlgOid || 'Unknown Algorithm',
    };
  }
}

/* ============================================================================
 * Extract Raw CMS /Contents Bytes from PDF /ByteRange Gap
 * ========================================================================== */
export function extractCmsDerFromByteRangeGap(
  pdfBytes: Uint8Array,
  gapStart: number,
  gapEnd: number
): Uint8Array | null {
  if (gapStart < 0 || gapEnd <= gapStart || gapEnd > pdfBytes.length) return null;
  const raw = pdfBytes.subarray(gapStart, gapEnd);

  // Trim surrounding whitespace
  let start = 0;
  let end = raw.length;
  while (start < end && (raw[start] === 0x20 || raw[start] === 0x0a || raw[start] === 0x0d || raw[start] === 0x09)) {
    start++;
  }
  while (end > start && (raw[end - 1] === 0x20 || raw[end - 1] === 0x0a || raw[end - 1] === 0x0d || raw[end - 1] === 0x09)) {
    end--;
  }
  if (end - start < 4) return null;

  // Case 1: Standard PDF Hex String `<3082...0000>`
  if (raw[start] === 0x3c /* '<' */ && raw[end - 1] === 0x3e /* '>' */) {
    const hexChars: number[] = [];
    for (let i = start + 1; i < end - 1; i++) {
      const c = raw[i];
      if (
        (c >= 0x30 && c <= 0x39) ||
        (c >= 0x41 && c <= 0x46) ||
        (c >= 0x61 && c <= 0x66)
      ) {
        hexChars.push(c);
      }
    }
    const byteLen = Math.floor(hexChars.length / 2);
    if (byteLen < 16) return null;
    const out = new Uint8Array(byteLen);
    const hexVal = (ch: number) =>
      ch >= 0x30 && ch <= 0x39
        ? ch - 0x30
        : ch >= 0x41 && ch <= 0x46
          ? ch - 0x41 + 10
          : ch - 0x61 + 10;
    for (let i = 0; i < byteLen; i++) {
      out[i] = (hexVal(hexChars[i * 2]) << 4) | hexVal(hexChars[i * 2 + 1]);
    }
    return out;
  }

  // Case 2: PDF Literal Binary String `(...)` with standard PDF backslash escapes
  if (raw[start] === 0x28 /* '(' */ && raw[end - 1] === 0x29 /* ')' */) {
    const out: number[] = [];
    for (let i = start + 1; i < end - 1; i++) {
      const c = raw[i];
      if (c === 0x5c /* '\\' */ && i + 1 < end - 1) {
        const next = raw[++i];
        if (next === 0x6e) out.push(0x0a);
        else if (next === 0x72) out.push(0x0d);
        else if (next === 0x74) out.push(0x09);
        else if (next === 0x62) out.push(0x08);
        else if (next === 0x66) out.push(0x0c);
        else if (next >= 0x30 && next <= 0x37) {
          let oct = next - 0x30;
          for (let k = 0; k < 2 && i + 1 < end - 1 && raw[i + 1] >= 0x30 && raw[i + 1] <= 0x37; k++) {
            oct = oct * 8 + (raw[++i] - 0x30);
          }
          out.push(oct & 0xff);
        } else {
          out.push(next);
        }
      } else {
        out.push(c);
      }
    }
    return new Uint8Array(out);
  }

  return null;
}

/* ============================================================================
 * Full RFC 5652 CMS SignedData Cryptographic Verification Pipeline
 * ========================================================================== */
export interface TrustedRootCaAnchor {
  label: string;
  authorityCategory: string;
  certDer: Uint8Array;
}

export interface CmsVerificationResult {
  verificationStatus: SignatureVerificationStatus;
  asn1Parsed: boolean;
  documentDigestMatches: boolean;
  cryptographicSignatureValid: boolean;
  digestAlgorithm: string;
  signatureAlgorithm: string;
  signedDigestHex?: string;
  computedDigestHex?: string;
  cmsSigningTimeIso?: string;
  hasTimestampToken: boolean;
  hasSigningCertificateV2?: boolean;
  padesLevel?: 'PAdES-B-T' | 'PAdES-B-B' | 'PKCS#7';
  matchedTrustedRootLabel?: string;
  governmentAuthorityHint?: string;
  certificate?: ParsedX509CertSummary;
  certificateChainCount: number;
  chainVerified: boolean;
  trustStatus: CertificateTrustStatus;
  verificationSummary: string;
  verificationChecks: string[];
}

export async function verifyCmsPkcs7DetachedSignature(params: {
  pdfBytes: Uint8Array;
  byteRange: [number, number, number, number];
  boundsValid: boolean;
  coversEntireDocument: boolean;
  subFilter?: string;
  trustedFingerprintsSha256?: Set<string>;
  trustedRootCaAnchors?: TrustedRootCaAnchor[];
}): Promise<CmsVerificationResult> {
  const {
    pdfBytes,
    byteRange,
    boundsValid,
    coversEntireDocument,
    subFilter = 'adbe.pkcs7.detached',
    trustedFingerprintsSha256,
    trustedRootCaAnchors = [],
  } = params;
  const [r0, l0, r1, l1] = byteRange;
  const checks: string[] = [];

  if (!boundsValid) {
    return {
      verificationStatus: 'unparseable',
      asn1Parsed: false,
      documentDigestMatches: false,
      cryptographicSignatureValid: false,
      digestAlgorithm: 'Unknown',
      signatureAlgorithm: 'Unknown',
      hasTimestampToken: false,
      certificateChainCount: 0,
      chainVerified: false,
      trustStatus: 'unknown-issuer',
      verificationSummary: 'Invalid /ByteRange offsets in signature dictionary.',
      verificationChecks: ['FAIL: /ByteRange offsets are out of document bounds.'],
    };
  }

  checks.push(
    coversEntireDocument
      ? 'PASS: /ByteRange spans 100% of PDF bytes outside /Contents.'
      : `NOTE: /ByteRange covers ${l0 + l1} of ${pdfBytes.byteLength} bytes (incremental update appended after signing).`
  );

  // Extract raw signed bytes `[r0..r0+l0)` + `[r1..r1+l1)`
  const signedDocBytes = new Uint8Array(l0 + l1);
  signedDocBytes.set(pdfBytes.subarray(r0, r0 + l0), 0);
  signedDocBytes.set(pdfBytes.subarray(r1, r1 + l1), l0);

  // Extract raw DER CMS payload from `/Contents` gap `[r0+l0 .. r1)`
  const cmsRaw = extractCmsDerFromByteRangeGap(pdfBytes, r0 + l0, r1);
  if (!cmsRaw || cmsRaw.length < 32) {
    return {
      verificationStatus: 'unparseable',
      asn1Parsed: false,
      documentDigestMatches: false,
      cryptographicSignatureValid: false,
      digestAlgorithm: 'SHA-256',
      signatureAlgorithm: 'Unknown',
      hasTimestampToken: false,
      certificateChainCount: 0,
      chainVerified: false,
      trustStatus: 'unknown-issuer',
      verificationSummary: 'Could not extract ASN.1 DER CMS payload from /Contents.',
      verificationChecks: [...checks, 'FAIL: Missing or empty /Contents PKCS#7 payload.'],
    };
  }

  try {
    // 1. Parse CMS ContentInfo -> SignedData
    const contentInfo = parseAsn1Node(cmsRaw, 0);
    if (contentInfo.tag !== 0x30 || contentInfo.children.length < 2) {
      throw new Error('Malformed CMS ContentInfo SEQUENCE');
    }
    const contentTypeOid = decodeOid(contentInfo.children[0].valueBytes);
    if (contentTypeOid !== '1.2.840.113549.1.7.2') {
      throw new Error(`Unsupported CMS contentType OID: ${contentTypeOid}`);
    }
    const contentExplicit0 = contentInfo.children[1];
    const signedData =
      contentExplicit0.tag === 0xa0 ? contentExplicit0.children[0] : contentExplicit0;
    if (!signedData || signedData.tag !== 0x30 || signedData.children.length < 4) {
      throw new Error('Malformed CMS SignedData SEQUENCE');
    }

    // Parse SignedData children:
    // version, digestAlgorithms, encapContentInfo, [0] certificates?, [1] crls?, signerInfos
    const certificates: ParsedX509Certificate[] = [];
    let signerInfosSet: Asn1Node | null = null;

    for (let i = 3; i < signedData.children.length; i++) {
      const child = signedData.children[i];
      if (child.tag === 0xa0) {
        // [0] IMPLICIT CertificateSet
        for (const certNode of child.children) {
          if (certNode.tag === 0x30) {
            try {
              certificates.push(await parseX509CertificateDer(certNode.rawBytes));
            } catch {
              // skip non-X.509 attribute certificates
            }
          }
        }
      } else if (child.tag === 0x31) {
        signerInfosSet = child;
      }
    }

    if (!signerInfosSet || signerInfosSet.children.length === 0) {
      throw new Error('No SignerInfo entries found in CMS SignedData');
    }

    const signerInfo = signerInfosSet.children[0];
    if (signerInfo.tag !== 0x30 || signerInfo.children.length < 5) {
      throw new Error('Malformed CMS SignerInfo SEQUENCE');
    }

    checks.push(
      `PASS: Parsed ASN.1 DER CMS SignedData (${certificates.length} embedded X.509 certificate${
        certificates.length === 1 ? '' : 's'
      }).`
    );

    // SignerInfo fields:
    // 0: version, 1: sid, 2: digestAlgorithm, [0] signedAttrs?, signatureAlgorithm, signature, [1] unsignedAttrs?
    const sidNode = signerInfo.children[1];
    const digestAlgNode = signerInfo.children[2];
    const digestAlgOid = digestAlgNode.children[0]
      ? decodeOid(digestAlgNode.children[0].valueBytes)
      : '';
    const digestHash: WebCryptoHashName = DIGEST_OID_MAP[digestAlgOid] || 'SHA-256';

    let pos = 3;
    let signedAttrsNode: Asn1Node | null = null;
    if (signerInfo.children[pos]?.tag === 0xa0) {
      signedAttrsNode = signerInfo.children[pos++];
    }
    const sigAlgNode = signerInfo.children[pos++];
    const sigOctetNode = signerInfo.children[pos++];
    let unsignedAttrsNode: Asn1Node | null = null;
    if (signerInfo.children[pos]?.tag === 0xa1) {
      unsignedAttrsNode = signerInfo.children[pos++];
    }

    if (!sigAlgNode || !sigOctetNode) {
      throw new Error('Missing signatureAlgorithm or signature bytes in SignerInfo');
    }

    const sigAlgOid = sigAlgNode.children[0] ? decodeOid(sigAlgNode.children[0].valueBytes) : '';
    const signatureBytes = extractOctetStringBytes(sigOctetNode);

    // 2. Match Leaf Signer X.509 Certificate via SignerIdentifier (IssuerAndSerialNumber or SKI)
    let signerCert: ParsedX509Certificate | undefined;
    if (sidNode.tag === 0x30 && sidNode.children.length >= 2) {
      const sidIssuerRaw = sidNode.children[0].rawBytes;
      const sidSerialHex = decodeIntegerHex(sidNode.children[1].valueBytes);
      signerCert =
        certificates.find(
          (c) => bytesEqual(c.rawIssuerBytes, sidIssuerRaw) && c.serialHex === sidSerialHex
        ) || certificates.find((c) => c.serialHex === sidSerialHex);
    } else if (sidNode.tag === 0x80) {
      const sidSki = sidNode.valueBytes;
      signerCert = certificates.find(
        (c) => c.subjectKeyIdentifier && bytesEqual(c.subjectKeyIdentifier, sidSki)
      );
    }
    if (!signerCert && certificates.length > 0) {
      signerCert = certificates[0];
    }

    if (!signerCert) {
      throw new Error('No X.509 signer certificate embedded inside PKCS#7 SignedData');
    }

    // 3. Extract Authenticated SignedAttributes (`messageDigest`, `signingTime`, PAdES `signingCertificateV2`)
    let signedDigestBytes: Uint8Array | null = null;
    let cmsSigningTimeIso: string | undefined;
    let hasSigningCertificateV2 = false;

    if (signedAttrsNode) {
      for (const attr of signedAttrsNode.children) {
        if (attr.tag !== 0x30 || attr.children.length < 2) continue;
        const attrOid = decodeOid(attr.children[0].valueBytes);
        const attrSet = attr.children[1];
        const firstVal = attrSet.children[0];
        if (!firstVal) continue;

        if (attrOid === '1.2.840.113549.1.9.4' && firstVal.tag === 0x04) {
          signedDigestBytes = extractOctetStringBytes(firstVal);
        } else if (attrOid === '1.2.840.113549.1.9.5') {
          const dt = decodeAsn1Time(firstVal);
          if (dt) cmsSigningTimeIso = dt.toISOString();
        } else if (
          attrOid === '1.2.840.113549.1.9.16.2.47' || // id-aa-signingCertificateV2 (PAdES / eIDAS)
          attrOid === '1.2.840.113549.1.9.16.2.12' // id-aa-signingCertificate (v1)
        ) {
          hasSigningCertificateV2 = true;
        }
      }
    }

    // Check RFC 3161 Timestamp Token in unsignedAttrs (`1.2.840.113549.1.9.16.2.14`)
    let hasTimestampToken = false;
    if (unsignedAttrsNode) {
      for (const attr of unsignedAttrsNode.children) {
        if (attr.tag === 0x30 && attr.children[0]) {
          if (decodeOid(attr.children[0].valueBytes) === '1.2.840.113549.1.9.16.2.14') {
            hasTimestampToken = true;
          }
        }
      }
    }

    const isPadesSubFilter = /ETSI\.CAdES\.detached/i.test(subFilter);
    const padesLevel: 'PAdES-B-T' | 'PAdES-B-B' | 'PKCS#7' =
      isPadesSubFilter || hasSigningCertificateV2
        ? hasTimestampToken
          ? 'PAdES-B-T'
          : 'PAdES-B-B'
        : 'PKCS#7';

    if (hasSigningCertificateV2) {
      checks.push('PASS: ETSI PAdES signingCertificateV2 (RFC 5035) authenticated attribute present.');
    }
    if (hasTimestampToken) {
      checks.push('PASS: RFC 3161 Timestamp Token (PAdES-B-T) present in unsignedAttrs.');
    }
    if (signerCert.qcStatements.hasQcCompliance) {
      const qcLabel =
        signerCert.qcStatements.qcType === 'qseal'
          ? 'QSeal (Qualified Electronic Seal)'
          : 'QES (Qualified Electronic Signature)';
      checks.push(
        `PASS: eIDAS qcStatements detected — ${qcLabel}${
          signerCert.qcStatements.hasQcSscd ? ' + Hardware QSCD / Smart Card' : ''
        }.`
      );
    }

    // 4. Compute Actual Cryptographic Digest of PDF /ByteRange Bytes
    const computedDigest = new Uint8Array(
      await crypto.subtle.digest(digestHash, new Uint8Array(signedDocBytes))
    );
    const computedDigestHex = bytesToHexUpper(computedDigest);
    const signedDigestHex = signedDigestBytes ? bytesToHexUpper(signedDigestBytes) : undefined;

    let documentDigestMatches = false;
    let payloadToVerify: Uint8Array;

    if (signedAttrsNode) {
      // RFC 5652 Section 5.4:
      // (a) signedAttrs.messageDigest MUST match actual digest of PDF signed byte ranges
      // (b) signature is computed over DER `SET OF` (tag 0x31) wrapping exact signedAttrs content
      documentDigestMatches = Boolean(
        signedDigestBytes && bytesEqual(signedDigestBytes, computedDigest)
      );
      checks.push(
        documentDigestMatches
          ? `PASS: Document ${digestHash} matches authenticated CMS messageDigest byte-for-byte.`
          : `FAIL: Document ${digestHash} DOES NOT match CMS messageDigest — PDF bytes were altered after signing!`
      );

      const innerAttrBytes = signedAttrsNode.indefinite
        ? concatBytes(signedAttrsNode.children.map((c) => c.rawBytes))
        : signedAttrsNode.valueBytes;
      payloadToVerify = derWrap(0x31, innerAttrBytes);
    } else {
      // Direct PKCS#7 signature without signedAttrs: signature is computed directly over signedDocBytes
      payloadToVerify = signedDocBytes;
      documentDigestMatches = true;
    }

    // 5. Real WebCrypto Asymmetric Signature Verification (RSA PKCS#1 v1.5 / RSA-PSS / ECDSA)
    const sigCheck = await verifySignatureWithSpki({
      cert: signerCert,
      sigAlgOid,
      sigAlgNode,
      digestHash,
      signedPayload: payloadToVerify,
      signatureBytes,
    });

    const cryptographicSignatureValid = sigCheck.valid;
    if (!signedAttrsNode) {
      documentDigestMatches = cryptographicSignatureValid;
    }

    checks.push(
      cryptographicSignatureValid
        ? `PASS: ${sigCheck.algorithmLabel} public-key cryptographic signature verified against ${signerCert.publicKeyLabel} X.509 SPKI.`
        : `FAIL: ${sigCheck.algorithmLabel} cryptographic signature verification FAILED!`
    );

    // 6. Verify Leaf Certificate Signature, Embedded Chain & Imported Trusted Government Root CAs
    const parsedTrustedRoots: Array<{
      anchor: TrustedRootCaAnchor;
      cert: ParsedX509Certificate;
    }> = [];
    for (const anchor of trustedRootCaAnchors) {
      try {
        const parsedRoot = await parseX509CertificateDer(anchor.certDer);
        parsedTrustedRoots.push({ anchor, cert: parsedRoot });
      } catch {
        // skip invalid anchor
      }
    }

    let certSignatureValid = false;
    let chainVerified = false;
    let matchedTrustedRootLabel: string | undefined;

    const findTrustedAnchorForCert = (cert: ParsedX509Certificate) =>
      parsedTrustedRoots.find((r) => r.cert.fingerprintSha256 === cert.fingerprintSha256);

    const findParent = (child: ParsedX509Certificate): { cert: ParsedX509Certificate; trustedLabel?: string } | null => {
      // Check embedded certificates first
      const embedded = certificates.find(
        (cand) => cand !== child && bytesEqual(cand.rawSubjectBytes, child.rawIssuerBytes)
      );
      if (embedded) {
        const anchorMatch = findTrustedAnchorForCert(embedded);
        return { cert: embedded, trustedLabel: anchorMatch?.anchor.label };
      }
      // Check imported Trusted Government / eIDAS / AATL Root CA anchors
      const trustedMatch = parsedTrustedRoots.find((r) =>
        bytesEqual(r.cert.rawSubjectBytes, child.rawIssuerBytes)
      );
      if (trustedMatch) {
        return { cert: trustedMatch.cert, trustedLabel: trustedMatch.anchor.label };
      }
      return null;
    };

    if (signerCert.isSelfSigned) {
      const selfRes = await verifySignatureWithSpki({
        cert: signerCert,
        sigAlgOid: signerCert.certSigAlgOid,
        sigAlgNode: signerCert.certSigAlgNode,
        digestHash: 'SHA-256',
        signedPayload: signerCert.tbsRawBytes,
        signatureBytes: signerCert.certSignatureBytes,
      });
      certSignatureValid = selfRes.valid;
      chainVerified = selfRes.valid;
      const directRoot = findTrustedAnchorForCert(signerCert);
      if (directRoot && selfRes.valid) {
        matchedTrustedRootLabel = directRoot.anchor.label;
      }
      checks.push(
        selfRes.valid
          ? 'PASS: Self-signed X.509 certificate signature verified.'
          : 'WARN: X.509 certificate self-signature check failed.'
      );
    } else {
      let cur: ParsedX509Certificate = signerCert;
      let allLinksValid = true;
      let linksChecked = 0;
      const visited = new Set<string>();
      while (cur && !visited.has(cur.fingerprintSha256) && linksChecked < 8) {
        visited.add(cur.fingerprintSha256);
        const directAnchor = findTrustedAnchorForCert(cur);
        if (directAnchor && linksChecked > 0) {
          matchedTrustedRootLabel = directAnchor.anchor.label;
        }
        const parentHit = cur.isSelfSigned ? { cert: cur, trustedLabel: directAnchor?.anchor.label } : findParent(cur);
        if (!parentHit) break;

        const linkRes = await verifySignatureWithSpki({
          cert: parentHit.cert,
          sigAlgOid: cur.certSigAlgOid,
          sigAlgNode: cur.certSigAlgNode,
          digestHash: 'SHA-256',
          signedPayload: cur.tbsRawBytes,
          signatureBytes: cur.certSignatureBytes,
        });
        if (cur === signerCert) certSignatureValid = linkRes.valid;
        if (!linkRes.valid) {
          allLinksValid = false;
          break;
        }
        linksChecked++;
        if (parentHit.trustedLabel) {
          matchedTrustedRootLabel = parentHit.trustedLabel;
        }
        if (parentHit.cert.fingerprintSha256 === cur.fingerprintSha256) break;
        cur = parentHit.cert;
      }
      chainVerified = linksChecked > 0 && allLinksValid;
      if (chainVerified && matchedTrustedRootLabel) {
        checks.push(
          `PASS: Verified ${linksChecked} X.509 chain link${
            linksChecked === 1 ? '' : 's'
          } cryptographically anchored to Trusted Root CA "${matchedTrustedRootLabel}".`
        );
      } else if (chainVerified) {
        checks.push(
          `PASS: Verified ${linksChecked} embedded X.509 certificate chain link${
            linksChecked === 1 ? '' : 's'
          } (import issuer Root CA to establish government trust anchor).`
        );
      } else if (linksChecked === 0) {
        checks.push(
          'INFO: External issuer CA certificate is not embedded or imported in Trusted Gov Root Store (leaf signature verified directly).'
        );
      } else {
        checks.push('WARN: X.509 certificate chain cryptographic verification failed.');
      }
    }

    // 7. Evaluate Trust Status & Certificate Validity Window
    const now = Date.now();
    const isExpired = Boolean(signerCert.validTo && signerCert.validTo.getTime() < now);
    const isNotYetValid = Boolean(signerCert.validFrom && signerCert.validFrom.getTime() > now);
    if (isExpired) {
      checks.push(`WARN: Signer certificate expired on ${signerCert.validTo?.toISOString().slice(0, 10)}.`);
    }

    const shortFp = signerCert.fingerprintSha256.split(':').slice(0, 10).join(':');
    const isLocallyTrusted = Boolean(
      trustedFingerprintsSha256 &&
        (trustedFingerprintsSha256.has(signerCert.fingerprintSha256) ||
          trustedFingerprintsSha256.has(shortFp))
    );

    const trustStatus: CertificateTrustStatus =
      chainVerified && matchedTrustedRootLabel
        ? signerCert.qcStatements.hasQcCompliance
          ? 'qes-qualified'
          : 'gov-ca-verified'
        : isLocallyTrusted
          ? 'local-trusted'
          : !signerCert.isSelfSigned && chainVerified
            ? 'ca-chain-verified'
            : signerCert.isSelfSigned
              ? 'self-signed'
              : 'unknown-issuer';

    // 8. Final Authoritative Cryptographic Verdict
    const cryptoFullyValid = documentDigestMatches && cryptographicSignatureValid;
    const verificationStatus: SignatureVerificationStatus = !cryptoFullyValid
      ? 'tampered'
      : coversEntireDocument
        ? 'valid'
        : 'valid-with-incremental-updates';

    const trustSuffix =
      trustStatus === 'qes-qualified'
        ? ` · Qualified (${matchedTrustedRootLabel})`
        : trustStatus === 'gov-ca-verified'
          ? ` · Trusted Root CA (${matchedTrustedRootLabel})`
          : '';

    const verificationSummary =
      verificationStatus === 'valid'
        ? `Cryptographically verified (${padesLevel}, ${sigCheck.algorithmLabel}, ${signerCert.publicKeyLabel}${trustSuffix}) — document intact.`
        : verificationStatus === 'valid-with-incremental-updates'
          ? `Cryptographically valid over signed revision (${padesLevel}, ${sigCheck.algorithmLabel}${trustSuffix}), with subsequent incremental updates appended.`
          : !documentDigestMatches
            ? `TAMPERED: PDF bytes no longer match the signed ${digestHash} messageDigest!`
            : `INVALID SIGNATURE: ${sigCheck.algorithmLabel} public-key verification failed!`;

    const certSummary: ParsedX509CertSummary = {
      subjectCommonName: signerCert.subjectAttrs.CN || 'Unknown Subject',
      subjectOrganization: signerCert.subjectAttrs.O || '',
      subjectDistinguishedName: signerCert.subjectDn,
      issuerCommonName: signerCert.issuerAttrs.CN || 'Unknown Issuer',
      issuerOrganization: signerCert.issuerAttrs.O || '',
      issuerDistinguishedName: signerCert.issuerDn,
      serialHex: signerCert.serialHex,
      fingerprintSha256: signerCert.fingerprintSha256,
      validFromIso: signerCert.validFrom ? signerCert.validFrom.toISOString().slice(0, 10) : '',
      validToIso: signerCert.validTo ? signerCert.validTo.toISOString().slice(0, 10) : '',
      isExpired,
      isNotYetValid,
      isSelfSigned: signerCert.isSelfSigned,
      publicKeyAlgorithm: signerCert.publicKeyLabel,
      signatureAlgorithm:
        SIG_ALG_LABELS[signerCert.certSigAlgOid] || signerCert.certSigAlgOid || 'Unknown',
      certSignatureValid,
      qcStatements: signerCert.qcStatements,
      keyUsageLabels: signerCert.keyUsageLabels,
      extendedKeyUsageLabels: signerCert.extendedKeyUsageLabels,
      matchedTrustedRootLabel,
      governmentAuthorityHint: signerCert.governmentAuthorityHint,
    };

    return {
      verificationStatus,
      asn1Parsed: true,
      documentDigestMatches,
      cryptographicSignatureValid,
      digestAlgorithm: digestHash,
      signatureAlgorithm: sigCheck.algorithmLabel,
      signedDigestHex,
      computedDigestHex,
      cmsSigningTimeIso,
      hasTimestampToken,
      hasSigningCertificateV2,
      padesLevel,
      matchedTrustedRootLabel,
      governmentAuthorityHint: signerCert.governmentAuthorityHint,
      certificate: certSummary,
      certificateChainCount: certificates.length,
      chainVerified,
      trustStatus,
      verificationSummary,
      verificationChecks: checks,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ASN.1 CMS parse error';
    return {
      verificationStatus: 'unparseable',
      asn1Parsed: false,
      documentDigestMatches: false,
      cryptographicSignatureValid: false,
      digestAlgorithm: 'Unknown',
      signatureAlgorithm: 'Unknown',
      hasTimestampToken: false,
      certificateChainCount: 0,
      chainVerified: false,
      trustStatus: 'unknown-issuer',
      verificationSummary: `Could not verify ASN.1 CMS payload: ${msg}`,
      verificationChecks: [...checks, `FAIL: ${msg}`],
    };
  }
}
