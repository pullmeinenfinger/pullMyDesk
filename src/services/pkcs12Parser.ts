/**
 * Pure-TypeScript RFC 7292 PKCS#12 (`.p12` / `.pfx`) & RFC 8018 Encrypted PKCS#8 (`.pem`)
 * Parser, Decryptor, and Export Builder — 100% local, zero external dependencies.
 *
 * Supports real government & qualified CA containers:
 * - Modern PBES2 (PBKDF2-HMAC-SHA1/256/384/512 + AES-128/192/256-CBC or 3DES-CBC)
 * - Legacy PKCS#12 PBE (RFC 7292 §B KDF + 3-Key/2-Key 3DES-CBC & RC2-40/128-CBC)
 * - Extracts leaf signing certificate, full Intermediate/Root CA chain, and RSA or ECDSA PKCS#8 key.
 */
import {
  bytesEqual,
  decodeOid,
  parseAsn1Node,
  parseX509CertificateDer,
  type Asn1Node,
} from './asn1CmsVerifier';

/* ============================================================================
 * ASN.1 Helper Utilities
 * ========================================================================== */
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

function extractOctetString(node: Asn1Node): Uint8Array {
  if (!node.isConstructed) return node.valueBytes;
  return concatBytes(node.children.map((c) => extractOctetString(c)));
}

function decodeSmallInt(bytes: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < bytes.length; i++) n = n * 256 + bytes[i];
  return n;
}

function stripPkcs7Padding(data: Uint8Array, blockSize: number): Uint8Array {
  if (data.length === 0 || data.length % blockSize !== 0) {
    throw new Error('Decrypted block length invalid (wrong PKCS#12 password?)');
  }
  const pad = data[data.length - 1];
  if (pad < 1 || pad > blockSize) {
    throw new Error('Invalid PKCS#7 padding (incorrect password or unsupported cipher).');
  }
  for (let i = data.length - pad; i < data.length; i++) {
    if (data[i] !== pad) {
      throw new Error('Corrupted PKCS#7 padding (incorrect password).');
    }
  }
  return data.subarray(0, data.length - pad);
}

/* ============================================================================
 * Pure-TS FIPS 46-3 DES / 3DES-CBC (for Legacy Government / Windows .pfx files)
 * ========================================================================== */
const DES_IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];
const DES_FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];
const DES_E = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11,
  12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18, 19, 20, 21, 20, 21,
  22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];
const DES_P = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];
const DES_PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];
const DES_PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4,
  26, 8, 16, 7, 27, 20, 13, 2, 41, 52, 31, 37, 47, 55, 30, 40,
  51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];
const DES_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
const DES_S = [
  [
    14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
    0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
    4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
    15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
  ],
  [
    15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
    3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
    0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
    13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
  ],
  [
    10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
    13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
    13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
    1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
  ],
  [
    7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
    13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
    10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
    3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
  ],
  [
    2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
    14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
    4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
    11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
  ],
  [
    12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
    10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
    9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
    4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
  ],
  [
    4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
    13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
    1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
    6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
  ],
  [
    13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
    1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
    7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
    2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
  ],
];

function getBit(bytes: Uint8Array, pos1Based: number): number {
  const idx = pos1Based - 1;
  return (bytes[idx >> 3] >> (7 - (idx & 7))) & 1;
}

function permuteBits(input: Uint8Array, table: number[]): Uint8Array {
  const out = new Uint8Array(Math.ceil(table.length / 8));
  for (let i = 0; i < table.length; i++) {
    if (getBit(input, table[i])) {
      out[i >> 3] |= 1 << (7 - (i & 7));
    }
  }
  return out;
}

function desSubkeys(key8: Uint8Array): Uint8Array[] {
  const pc1 = permuteBits(key8, DES_PC1);
  // Extract 28-bit C and D
  let C = ((pc1[0] << 20) | (pc1[1] << 12) | (pc1[2] << 4) | (pc1[3] >> 4)) >>> 0;
  let D = (((pc1[3] & 0x0f) << 24) | (pc1[4] << 16) | (pc1[5] << 8) | pc1[6]) >>> 0;
  const subkeys: Uint8Array[] = [];
  const cd = new Uint8Array(7);
  for (let r = 0; r < 16; r++) {
    const s = DES_SHIFTS[r];
    C = (((C << s) | (C >>> (28 - s))) & 0x0fffffff) >>> 0;
    D = (((D << s) | (D >>> (28 - s))) & 0x0fffffff) >>> 0;
    cd[0] = (C >>> 20) & 0xff;
    cd[1] = (C >>> 12) & 0xff;
    cd[2] = (C >>> 4) & 0xff;
    cd[3] = ((C & 0x0f) << 4) | ((D >>> 24) & 0x0f);
    cd[4] = (D >>> 16) & 0xff;
    cd[5] = (D >>> 8) & 0xff;
    cd[6] = D & 0xff;
    subkeys.push(permuteBits(cd, DES_PC2));
  }
  return subkeys;
}

function desBlock(block8: Uint8Array, subkeys: Uint8Array[], decrypt: boolean): Uint8Array {
  const ip = permuteBits(block8, DES_IP);
  let L = ip.subarray(0, 4);
  let R = ip.subarray(4, 8);
  for (let r = 0; r < 16; r++) {
    const k = subkeys[decrypt ? 15 - r : r];
    const er = permuteBits(R, DES_E);
    for (let i = 0; i < 6; i++) er[i] ^= k[i];
    // 8 S-boxes (6 bits -> 4 bits)
    const sOut = new Uint8Array(4);
    for (let box = 0; box < 8; box++) {
      const bOff = box * 6;
      let val6 = 0;
      for (let b = 0; b < 6; b++) {
        val6 = (val6 << 1) | getBit(er, bOff + b + 1);
      }
      const row = ((val6 & 0x20) >> 4) | (val6 & 0x01);
      const col = (val6 >> 1) & 0x0f;
      const nibble = DES_S[box][row * 16 + col];
      if ((box & 1) === 0) sOut[box >> 1] = nibble << 4;
      else sOut[box >> 1] |= nibble;
    }
    const f = permuteBits(sOut, DES_P);
    const nextR = new Uint8Array(4);
    for (let i = 0; i < 4; i++) nextR[i] = L[i] ^ f[i];
    L = R;
    R = nextR;
  }
  const combined = new Uint8Array(8);
  combined.set(R, 0);
  combined.set(L, 4);
  return permuteBits(combined, DES_FP);
}

export function tripleDesCbcEncrypt(
  plaintext: Uint8Array,
  key24: Uint8Array,
  iv8: Uint8Array
): Uint8Array {
  const padLen = 8 - (plaintext.length % 8);
  const padded = new Uint8Array(plaintext.length + padLen);
  padded.set(plaintext);
  padded.fill(padLen, plaintext.length);

  const k1 = desSubkeys(key24.subarray(0, 8));
  const k2 = desSubkeys(key24.subarray(8, 16));
  const k3 = desSubkeys(key24.length >= 24 ? key24.subarray(16, 24) : key24.subarray(0, 8));

  const out = new Uint8Array(padded.length);
  let prev: Uint8Array = new Uint8Array(iv8.subarray(0, 8));
  for (let off = 0; off < padded.length; off += 8) {
    const xored = new Uint8Array(8);
    for (let i = 0; i < 8; i++) xored[i] = padded[off + i] ^ prev[i];
    const b1 = desBlock(xored, k1, false);
    const b2 = desBlock(b1, k2, true);
    const b3 = desBlock(b2, k3, false);
    out.set(b3, off);
    prev = b3;
  }
  return out;
}

export function tripleDesCbcDecrypt(
  ciphertext: Uint8Array,
  key24: Uint8Array,
  iv8: Uint8Array
): Uint8Array {
  if (ciphertext.length === 0 || ciphertext.length % 8 !== 0) {
    throw new Error('Invalid 3DES-CBC ciphertext block length.');
  }
  const k1 = desSubkeys(key24.subarray(0, 8));
  const k2 = desSubkeys(key24.subarray(8, 16));
  const k3 = desSubkeys(key24.length >= 24 ? key24.subarray(16, 24) : key24.subarray(0, 8));

  const out = new Uint8Array(ciphertext.length);
  let prev = iv8.subarray(0, 8);
  for (let off = 0; off < ciphertext.length; off += 8) {
    const blk = ciphertext.subarray(off, off + 8);
    const d1 = desBlock(blk, k3, true);
    const d2 = desBlock(d1, k2, false);
    const d3 = desBlock(d2, k1, true);
    for (let i = 0; i < 8; i++) out[off + i] = d3[i] ^ prev[i];
    prev = blk;
  }
  return stripPkcs7Padding(out, 8);
}

/* ============================================================================
 * Pure-TS RFC 2268 RC2-CBC Decryptor (for legacy RC2-40 / RC2-128 .pfx certBags)
 * ========================================================================== */
const RC2_PITABLE = [
  0xd9, 0x78, 0xf9, 0xc4, 0x19, 0xdd, 0xb5, 0xed, 0x28, 0xe9, 0xfd, 0x79, 0x4a, 0xa0, 0xd8, 0x9d,
  0xc6, 0x7e, 0x37, 0x83, 0x2b, 0x76, 0x53, 0x8e, 0x62, 0x4c, 0x64, 0x88, 0x44, 0x8b, 0xfb, 0xa2,
  0x17, 0x9a, 0x59, 0xf5, 0x87, 0xb3, 0x4f, 0x13, 0x61, 0x45, 0x6d, 0x8d, 0x09, 0x81, 0x7d, 0x32,
  0xbd, 0x8f, 0x40, 0xeb, 0x86, 0xb7, 0x7b, 0x0b, 0xf0, 0x95, 0x21, 0x22, 0x5c, 0x6b, 0x4e, 0x82,
  0x54, 0xd6, 0x65, 0x93, 0xce, 0x60, 0xb2, 0x1c, 0x73, 0x56, 0xc0, 0x14, 0xa7, 0x8c, 0xf1, 0xdc,
  0x12, 0x75, 0xca, 0x1f, 0x3b, 0xbe, 0xe4, 0xd1, 0x42, 0x3d, 0xd4, 0x30, 0xa3, 0x3c, 0xb6, 0x26,
  0x6f, 0xbf, 0x0e, 0xda, 0x46, 0x69, 0x07, 0x57, 0x27, 0xf2, 0x1d, 0x9b, 0xbc, 0x94, 0x43, 0x03,
  0xf8, 0x11, 0xc7, 0xf6, 0x90, 0xef, 0x3e, 0xe7, 0x06, 0xc3, 0xd5, 0x2f, 0xc8, 0x66, 0x1e, 0xd7,
  0x08, 0xe8, 0xea, 0xde, 0x80, 0x52, 0xee, 0xf7, 0x84, 0xaa, 0x72, 0xac, 0x35, 0x4d, 0x6a, 0x2a,
  0x96, 0x1a, 0xd2, 0x71, 0x5a, 0x15, 0x49, 0x74, 0x4b, 0x9f, 0xd0, 0x5e, 0x04, 0x18, 0xa4, 0xec,
  0xc2, 0xe0, 0x41, 0x6e, 0x0f, 0x51, 0xcb, 0xcc, 0x24, 0x91, 0xaf, 0x50, 0xa1, 0xf4, 0x70, 0x39,
  0x99, 0x7c, 0x3a, 0x85, 0x23, 0xb8, 0xb4, 0x7a, 0xfc, 0x02, 0x36, 0x5b, 0x25, 0x55, 0x97, 0x31,
  0x2d, 0x5d, 0xfa, 0x98, 0xe3, 0x8a, 0x92, 0xae, 0x05, 0xdf, 0x29, 0x10, 0x67, 0x6c, 0xba, 0xc9,
  0xd3, 0x00, 0xe6, 0xcf, 0xe1, 0x9e, 0xa8, 0x2c, 0x63, 0x16, 0x01, 0x3f, 0x58, 0xe2, 0x89, 0xa9,
  0x0d, 0x38, 0x34, 0x1b, 0xab, 0x33, 0xff, 0xb0, 0xbb, 0x48, 0x0c, 0x5f, 0xb9, 0xb1, 0xcd, 0x2e,
  0xc5, 0xf3, 0xdb, 0x47, 0xe5, 0xa5, 0x9c, 0x77, 0x0a, 0xa6, 0x20, 0x68, 0xfe, 0x7f, 0xc1, 0xad,
];

function rc2KeySchedule(key: Uint8Array, effectiveBits: number): Uint16Array {
  const L = new Uint8Array(128);
  L.set(key.subarray(0, Math.min(128, key.length)));
  const T = key.length;
  for (let i = T; i < 128; i++) {
    L[i] = RC2_PITABLE[(L[i - 1] + L[i - T]) & 0xff];
  }
  const T8 = Math.ceil(effectiveBits / 8);
  const TM = 255 >> (8 * T8 - effectiveBits);
  L[128 - T8] = RC2_PITABLE[L[128 - T8] & TM];
  for (let i = 127 - T8; i >= 0; i--) {
    L[i] = RC2_PITABLE[L[i + 1] ^ L[i + T8]];
  }
  const K = new Uint16Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = L[2 * i] | (L[2 * i + 1] << 8);
  }
  return K;
}

function ror16(v: number, s: number): number {
  return ((v >>> s) | (v << (16 - s))) & 0xffff;
}

function rc2CbcDecrypt(
  ciphertext: Uint8Array,
  key: Uint8Array,
  iv8: Uint8Array,
  effectiveBits: number
): Uint8Array {
  if (ciphertext.length === 0 || ciphertext.length % 8 !== 0) {
    throw new Error('Invalid RC2-CBC ciphertext length.');
  }
  const K = rc2KeySchedule(key, effectiveBits);
  const out = new Uint8Array(ciphertext.length);
  let prev = iv8.subarray(0, 8);

  for (let off = 0; off < ciphertext.length; off += 8) {
    const blk = ciphertext.subarray(off, off + 8);
    let R0 = blk[0] | (blk[1] << 8);
    let R1 = blk[2] | (blk[3] << 8);
    let R2 = blk[4] | (blk[5] << 8);
    let R3 = blk[6] | (blk[7] << 8);

    let j = 63;
    const rMix = () => {
      R3 = ror16(R3, 5);
      R3 = (R3 - K[j--] - (R2 & R1) - (~R2 & R0)) & 0xffff;
      R2 = ror16(R2, 3);
      R2 = (R2 - K[j--] - (R1 & R0) - (~R1 & R3)) & 0xffff;
      R1 = ror16(R1, 2);
      R1 = (R1 - K[j--] - (R0 & R3) - (~R0 & R2)) & 0xffff;
      R0 = ror16(R0, 1);
      R0 = (R0 - K[j--] - (R3 & R2) - (~R3 & R1)) & 0xffff;
    };
    const rMash = () => {
      R3 = (R3 - K[R2 & 63]) & 0xffff;
      R2 = (R2 - K[R1 & 63]) & 0xffff;
      R1 = (R1 - K[R0 & 63]) & 0xffff;
      R0 = (R0 - K[R3 & 63]) & 0xffff;
    };

    for (let r = 0; r < 5; r++) rMix();
    rMash();
    for (let r = 0; r < 6; r++) rMix();
    rMash();
    for (let r = 0; r < 5; r++) rMix();

    const plain = new Uint8Array([
      R0 & 0xff, R0 >> 8, R1 & 0xff, R1 >> 8,
      R2 & 0xff, R2 >> 8, R3 & 0xff, R3 >> 8,
    ]);
    for (let i = 0; i < 8; i++) out[off + i] = plain[i] ^ prev[i];
    prev = blk;
  }

  return stripPkcs7Padding(out, 8);
}

/* ============================================================================
 * RFC 7292 Appendix B Key/IV Derivation (PKCS#12 PBE KDF)
 * ========================================================================== */
function encodeBmpPassword(password: string): Uint8Array {
  if (password.length === 0) return new Uint8Array(0);
  const out = new Uint8Array((password.length + 1) * 2);
  for (let i = 0; i < password.length; i++) {
    const code = password.charCodeAt(i);
    out[i * 2] = (code >> 8) & 0xff;
    out[i * 2 + 1] = code & 0xff;
  }
  // Trailing 0x00 0x00 per RFC 7292 §B.1
  return out;
}

export async function pkcs12DeriveBytes(
  password: string,
  salt: Uint8Array,
  iterations: number,
  idByte: 1 | 2 | 3, // 1=key, 2=IV, 3=MAC
  outLen: number,
  hashAlg: 'SHA-1' | 'SHA-256' = 'SHA-1'
): Promise<Uint8Array> {
  const v = 64; // SHA-1 & SHA-256 block size in bytes
  const u = hashAlg === 'SHA-256' ? 32 : 20;
  const D = new Uint8Array(v).fill(idByte);

  const buildPadded = (src: Uint8Array): Uint8Array => {
    if (src.length === 0) return new Uint8Array(0);
    const len = v * Math.ceil(src.length / v);
    const res = new Uint8Array(len);
    for (let i = 0; i < len; i++) res[i] = src[i % src.length];
    return res;
  };

  const S = buildPadded(salt);
  const P = buildPadded(encodeBmpPassword(password));
  const I = concatBytes([S, P]);

  const c = Math.ceil(outLen / u);
  const out = new Uint8Array(c * u);

  for (let i = 0; i < c; i++) {
    let A = new Uint8Array(await crypto.subtle.digest(hashAlg, new Uint8Array(concatBytes([D, I]))));
    for (let r = 1; r < iterations; r++) {
      A = new Uint8Array(await crypto.subtle.digest(hashAlg, new Uint8Array(A)));
    }
    out.set(A, i * u);

    if (i < c - 1 && I.length > 0) {
      const B = new Uint8Array(v);
      for (let k = 0; k < v; k++) B[k] = A[k % A.length];
      // Add (B + 1) mod 2^(8v) to each v-byte chunk of I
      for (let off = 0; off < I.length; off += v) {
        let carry = 1;
        for (let k = v - 1; k >= 0; k--) {
          const sum = I[off + k] + B[k] + carry;
          I[off + k] = sum & 0xff;
          carry = sum >> 8;
        }
      }
    }
  }

  return out.subarray(0, outLen);
}

/* ============================================================================
 * PBES2 (RFC 8018) & PKCS#12 PBE Algorithm Decryptor
 * ========================================================================== */
const PBKDF2_PRF_HASH: Record<string, 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512'> = {
  '1.2.840.113549.2.7': 'SHA-1',
  '1.2.840.113549.2.9': 'SHA-256',
  '1.2.840.113549.2.10': 'SHA-384',
  '1.2.840.113549.2.11': 'SHA-512',
};

async function decryptPbePayload(
  algIdNode: Asn1Node,
  ciphertext: Uint8Array,
  password: string
): Promise<Uint8Array> {
  const algOid = decodeOid(algIdNode.children[0].valueBytes);
  const paramsNode = algIdNode.children[1];

  // Case 1: PBES2 (`1.2.840.113549.1.5.13`)
  if (algOid === '1.2.840.113549.1.5.13' && paramsNode && paramsNode.children.length >= 2) {
    const kdfAlgNode = paramsNode.children[0];
    const encSchemeNode = paramsNode.children[1];
    const kdfOid = decodeOid(kdfAlgNode.children[0].valueBytes);
    if (kdfOid !== '1.2.840.113549.1.5.12') {
      throw new Error(`Unsupported PBES2 KDF OID: ${kdfOid}`);
    }
    const pbkdf2Params = kdfAlgNode.children[1];
    const salt = extractOctetString(pbkdf2Params.children[0]);
    const iterations = decodeSmallInt(pbkdf2Params.children[1].valueBytes);

    let keyLenHint: number | null = null;
    let prfHash: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-1';
    for (let idx = 2; idx < pbkdf2Params.children.length; idx++) {
      const ch = pbkdf2Params.children[idx];
      if (ch.tag === 0x02) {
        keyLenHint = decodeSmallInt(ch.valueBytes);
      } else if (ch.tag === 0x30 && ch.children[0]) {
        const prfOid = decodeOid(ch.children[0].valueBytes);
        prfHash = PBKDF2_PRF_HASH[prfOid] || 'SHA-1';
      }
    }

    const encOid = decodeOid(encSchemeNode.children[0].valueBytes);
    const iv = extractOctetString(encSchemeNode.children[1]);

    const aesKeyBitsMap: Record<string, number> = {
      '2.16.840.1.101.3.4.1.2': 128, // AES-128-CBC
      '2.16.840.1.101.3.4.1.22': 192, // AES-192-CBC
      '2.16.840.1.101.3.4.1.42': 256, // AES-256-CBC
    };

    const baseKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );

    if (aesKeyBitsMap[encOid]) {
      const bits = keyLenHint ? keyLenHint * 8 : aesKeyBitsMap[encOid];
      const derivedBits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: new Uint8Array(salt), iterations, hash: prfHash },
        baseKey,
        bits
      );
      const aesKey = await crypto.subtle.importKey(
        'raw',
        derivedBits,
        { name: 'AES-CBC' },
        false,
        ['decrypt']
      );
      try {
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-CBC', iv: new Uint8Array(iv) },
          aesKey,
          new Uint8Array(ciphertext)
        );
        return new Uint8Array(plainBuf);
      } catch {
        throw new Error('Failed to decrypt PBES2 AES-CBC payload — incorrect password.');
      }
    }

    if (encOid === '1.2.840.113549.3.7') {
      const derivedBits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: new Uint8Array(salt), iterations, hash: prfHash },
        baseKey,
        192
      );
      return tripleDesCbcDecrypt(ciphertext, new Uint8Array(derivedBits), iv);
    }

    throw new Error(`Unsupported PBES2 encryption cipher OID: ${encOid}`);
  }

  // Case 2: Legacy PKCS#12 PBE (`1.2.840.113549.1.12.1.*`)
  if (paramsNode && paramsNode.children.length >= 2) {
    const salt = extractOctetString(paramsNode.children[0]);
    const iterations = decodeSmallInt(paramsNode.children[1].valueBytes);

    if (algOid === '1.2.840.113549.1.12.1.3') {
      // pbeWithSHAAnd3-KeyTripleDES-CBC
      const key = await pkcs12DeriveBytes(password, salt, iterations, 1, 24, 'SHA-1');
      const iv = await pkcs12DeriveBytes(password, salt, iterations, 2, 8, 'SHA-1');
      return tripleDesCbcDecrypt(ciphertext, key, iv);
    }
    if (algOid === '1.2.840.113549.1.12.1.4') {
      // pbeWithSHAAnd2-KeyTripleDES-CBC
      const key = await pkcs12DeriveBytes(password, salt, iterations, 1, 16, 'SHA-1');
      const iv = await pkcs12DeriveBytes(password, salt, iterations, 2, 8, 'SHA-1');
      return tripleDesCbcDecrypt(ciphertext, key, iv);
    }
    if (algOid === '1.2.840.113549.1.12.1.6') {
      // pbeWithSHAAnd40BitRC2-CBC
      const key = await pkcs12DeriveBytes(password, salt, iterations, 1, 5, 'SHA-1');
      const iv = await pkcs12DeriveBytes(password, salt, iterations, 2, 8, 'SHA-1');
      return rc2CbcDecrypt(ciphertext, key, iv, 40);
    }
    if (algOid === '1.2.840.113549.1.12.1.5') {
      // pbeWithSHAAnd128BitRC2-CBC
      const key = await pkcs12DeriveBytes(password, salt, iterations, 1, 16, 'SHA-1');
      const iv = await pkcs12DeriveBytes(password, salt, iterations, 2, 8, 'SHA-1');
      return rc2CbcDecrypt(ciphertext, key, iv, 128);
    }
  }

  throw new Error(`Unsupported PKCS#12 / PKCS#8 encryption OID: ${algOid}`);
}

/* ============================================================================
 * Decrypt Encrypted PKCS#8 PrivateKeyInfo (from .p12 or ENCRYPTED PRIVATE KEY PEM)
 * ========================================================================== */
export async function decryptEncryptedPrivateKeyInfoDer(
  encPkiDer: Uint8Array,
  password: string
): Promise<Uint8Array> {
  const seq = parseAsn1Node(encPkiDer, 0);
  if (seq.tag !== 0x30 || seq.children.length < 2) {
    throw new Error('Malformed EncryptedPrivateKeyInfo ASN.1 structure.');
  }
  const algIdNode = seq.children[0];
  const encryptedData = extractOctetString(seq.children[1]);
  return decryptPbePayload(algIdNode, encryptedData, password);
}

/* ============================================================================
 * Public API: Parse RFC 7292 PKCS#12 (`.p12` / `.pfx`) Bundle
 * ========================================================================== */
export interface ParsedPkcs12Bundle {
  leafCertDer: Uint8Array;
  caChainDer: Uint8Array[];
  pkcs8PrivateKeyDer: Uint8Array;
  friendlyName?: string;
}

interface ExtractedBagCert {
  certDer: Uint8Array;
  localKeyId?: Uint8Array;
  friendlyName?: string;
}

interface ExtractedBagKey {
  pkcs8Der: Uint8Array;
  localKeyId?: Uint8Array;
  friendlyName?: string;
}

function readBagAttributes(bagNode: Asn1Node): {
  localKeyId?: Uint8Array;
  friendlyName?: string;
} {
  let localKeyId: Uint8Array | undefined;
  let friendlyName: string | undefined;
  if (bagNode.children.length < 3 || bagNode.children[2].tag !== 0x31) return {};

  for (const attr of bagNode.children[2].children) {
    if (attr.tag !== 0x30 || attr.children.length < 2) continue;
    const oid = decodeOid(attr.children[0].valueBytes);
    const valNode = attr.children[1].children[0];
    if (!valNode) continue;
    if (oid === '1.2.840.113549.1.9.21') {
      // localKeyId
      localKeyId = extractOctetString(valNode);
    } else if (oid === '1.2.840.113549.1.9.20') {
      // friendlyName (BMPString)
      const b = valNode.valueBytes;
      let s = '';
      for (let i = 0; i + 1 < b.length; i += 2) {
        s += String.fromCharCode((b[i] << 8) | b[i + 1]);
      }
      friendlyName = s.trim();
    }
  }
  return { localKeyId, friendlyName };
}

async function processSafeContents(
  safeContentsDer: Uint8Array,
  password: string,
  certs: ExtractedBagCert[],
  keys: ExtractedBagKey[]
): Promise<void> {
  const seq = parseAsn1Node(safeContentsDer, 0);
  if (seq.tag !== 0x30) return;

  for (const bag of seq.children) {
    if (bag.tag !== 0x30 || bag.children.length < 2) continue;
    const bagId = decodeOid(bag.children[0].valueBytes);
    const bagValExplicit = bag.children[1];
    const bagVal = bagValExplicit.tag === 0xa0 ? bagValExplicit.children[0] : bagValExplicit;
    if (!bagVal) continue;
    const attrs = readBagAttributes(bag);

    if (bagId === '1.2.840.113549.1.12.10.1.1') {
      // keyBag (unencrypted PrivateKeyInfo)
      keys.push({ pkcs8Der: bagVal.rawBytes, ...attrs });
    } else if (bagId === '1.2.840.113549.1.12.10.1.2') {
      // pkcs8ShroudedKeyBag (EncryptedPrivateKeyInfo)
      const pkcs8Der = await decryptEncryptedPrivateKeyInfoDer(bagVal.rawBytes, password);
      keys.push({ pkcs8Der, ...attrs });
    } else if (bagId === '1.2.840.113549.1.12.10.1.3') {
      // certBag -> SEQUENCE { certId OID, [0] EXPLICIT certValue }
      if (bagVal.tag === 0x30 && bagVal.children.length >= 2) {
        const certTypeOid = decodeOid(bagVal.children[0].valueBytes);
        if (certTypeOid === '1.2.840.113549.1.9.22.1') {
          const valContainer = bagVal.children[1].children[0] || bagVal.children[1];
          const certDer = extractOctetString(valContainer);
          certs.push({ certDer, ...attrs });
        }
      }
    } else if (bagId === '1.2.840.113549.1.12.10.1.6') {
      // safeContentsBag (nested)
      await processSafeContents(bagVal.rawBytes, password, certs, keys);
    }
  }
}

export async function parsePkcs12Bundle(
  p12Bytes: Uint8Array,
  password: string
): Promise<ParsedPkcs12Bundle> {
  const pfx = parseAsn1Node(p12Bytes, 0);
  if (pfx.tag !== 0x30 || pfx.children.length < 2) {
    throw new Error('Not a valid ASN.1 PKCS#12 (.p12 / .pfx) file.');
  }

  const authSafe = pfx.children[1];
  if (authSafe.tag !== 0x30 || authSafe.children.length < 2) {
    throw new Error('Malformed PKCS#12 AuthSafe ContentInfo.');
  }
  const authSafeType = decodeOid(authSafe.children[0].valueBytes);
  if (authSafeType !== '1.2.840.113549.1.7.1') {
    throw new Error(`Unsupported PKCS#12 AuthSafe type: ${authSafeType}`);
  }
  const authSafeContentNode =
    authSafe.children[1].tag === 0xa0 ? authSafe.children[1].children[0] : authSafe.children[1];
  const authSafeBytes = extractOctetString(authSafeContentNode);
  const authenticatedSafeSeq = parseAsn1Node(authSafeBytes, 0);

  const certs: ExtractedBagCert[] = [];
  const keys: ExtractedBagKey[] = [];

  for (const contentInfo of authenticatedSafeSeq.children) {
    if (contentInfo.tag !== 0x30 || contentInfo.children.length < 2) continue;
    const ciType = decodeOid(contentInfo.children[0].valueBytes);
    const ciExplicit = contentInfo.children[1];
    const ciVal = ciExplicit.tag === 0xa0 ? ciExplicit.children[0] : ciExplicit;
    if (!ciVal) continue;

    if (ciType === '1.2.840.113549.1.7.1') {
      // id-data (unencrypted SafeContents — keys inside may still be shrouded)
      const safeBytes = extractOctetString(ciVal);
      await processSafeContents(safeBytes, password, certs, keys);
    } else if (ciType === '1.2.840.113549.1.7.6') {
      // id-encryptedData: SEQUENCE { version, encryptedContentInfo }
      const encContentInfo = ciVal.children[1];
      if (!encContentInfo || encContentInfo.children.length < 3) continue;
      const algIdNode = encContentInfo.children[1];
      const encryptedNode = encContentInfo.children[2];
      const encryptedBytes = extractOctetString(encryptedNode);
      const decryptedSafe = await decryptPbePayload(algIdNode, encryptedBytes, password);
      await processSafeContents(decryptedSafe, password, certs, keys);
    }
  }

  if (keys.length === 0) {
    throw new Error('No private key found inside this PKCS#12 (.p12/.pfx) container.');
  }
  if (certs.length === 0) {
    throw new Error('No X.509 certificate found inside this PKCS#12 (.p12/.pfx) container.');
  }

  const primaryKey = keys[0];

  // Match leaf certificate by localKeyId first, then by non-CA / non-issuer heuristic
  let leafIdx = -1;
  if (primaryKey.localKeyId) {
    leafIdx = certs.findIndex(
      (c) => c.localKeyId && bytesEqual(c.localKeyId, primaryKey.localKeyId!)
    );
  }
  if (leafIdx < 0) {
    // Parse certs and pick the leaf (one whose Subject is NOT another cert's Issuer)
    const parsedCerts = await Promise.all(
      certs.map(async (c) => {
        try {
          return await parseX509CertificateDer(c.certDer);
        } catch {
          return null;
        }
      })
    );
    leafIdx = parsedCerts.findIndex((cand, idx) => {
      if (!cand) return false;
      const isIssuerOfAnother = parsedCerts.some(
        (other, oIdx) =>
          oIdx !== idx && other !== null && bytesEqual(cand.rawSubjectBytes, other.rawIssuerBytes)
      );
      return !isIssuerOfAnother;
    });
    if (leafIdx < 0) leafIdx = 0;
  }

  const leaf = certs[leafIdx];
  const caChainDer = certs.filter((_, idx) => idx !== leafIdx).map((c) => c.certDer);

  return {
    leafCertDer: leaf.certDer,
    caChainDer,
    pkcs8PrivateKeyDer: primaryKey.pkcs8Der,
    friendlyName: leaf.friendlyName || primaryKey.friendlyName,
  };
}

/* ============================================================================
 * RFC 7292 PKCS#12 (.p12) Export Builder (PBES2 PBKDF2-SHA256 + AES-256-CBC)
 * ========================================================================== */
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
  return concatBytes([new Uint8Array([tag]), derLen(content.length), content]);
}
const derSeq = (...items: Uint8Array[]) => derNode(0x30, concatBytes(items));
const derSet = (...items: Uint8Array[]) => derNode(0x31, concatBytes(items));
const derOctet = (b: Uint8Array) => derNode(0x04, b);
const derSmallInt = (v: number) => new Uint8Array([0x02, 0x01, v & 0xff]);
function derInt(val: number): Uint8Array {
  const bytes: number[] = [];
  let n = val;
  if (n === 0) return derSmallInt(0);
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n = Math.floor(n / 256);
  }
  if (bytes[0] & 0x80) bytes.unshift(0);
  return derNode(0x02, new Uint8Array(bytes));
}
function derOid(dotOid: string): Uint8Array {
  const arcs = dotOid.split('.').map((x) => parseInt(x, 10));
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

async function encryptPbes2Aes256Cbc(
  plainDer: Uint8Array,
  password: string,
  iterations = 60_000
): Promise<{ algIdDer: Uint8Array; ciphertext: Uint8Array }> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(16);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-CBC', length: 256 },
    false,
    ['encrypt']
  );
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-CBC', iv },
    aesKey,
    new Uint8Array(plainDer)
  );

  const pbkdf2Alg = derSeq(
    derOid('1.2.840.113549.1.5.12'),
    derSeq(
      derOctet(salt),
      derInt(iterations),
      derSeq(derOid('1.2.840.113549.2.9'), new Uint8Array([0x05, 0x00])) // hmacWithSHA256
    )
  );
  const aesAlg = derSeq(derOid('2.16.840.1.101.3.4.1.42'), derOctet(iv));
  const algIdDer = derSeq(derOid('1.2.840.113549.1.5.13'), derSeq(pbkdf2Alg, aesAlg));

  return { algIdDer, ciphertext: new Uint8Array(cipherBuf) };
}

/**
 * Builds a standards-compliant password-encrypted RFC 7292 `.p12` container
 * (compatible with OpenSSL 3, Windows Certificate Store, macOS Keychain, and LocalPDF Studio).
 */
export async function buildPkcs12Bundle(params: {
  leafCertDer: Uint8Array;
  caChainDer?: Uint8Array[];
  pkcs8PrivateKeyDer: Uint8Array;
  password: string;
  friendlyName?: string;
  useLegacy3DesForCompat?: boolean;
}): Promise<Uint8Array> {
  const { leafCertDer, caChainDer = [], pkcs8PrivateKeyDer, password, useLegacy3DesForCompat } =
    params;

  const localKeyId = new Uint8Array(
    await crypto.subtle.digest('SHA-1', new Uint8Array(leafCertDer))
  );
  const localKeyIdAttr = derSeq(derOid('1.2.840.113549.1.9.21'), derSet(derOctet(localKeyId)));
  const bagAttrsLeaf = derSet(localKeyIdAttr);

  // 1. Shrouded Key Bag
  let shroudedKeyDer: Uint8Array;
  if (useLegacy3DesForCompat) {
    const salt = new Uint8Array(8);
    crypto.getRandomValues(salt);
    const iters = 2048;
    const key = await pkcs12DeriveBytes(password, salt, iters, 1, 24, 'SHA-1');
    const iv = await pkcs12DeriveBytes(password, salt, iters, 2, 8, 'SHA-1');
    const ct = tripleDesCbcEncrypt(pkcs8PrivateKeyDer, key, iv);
    const pbeAlg = derSeq(
      derOid('1.2.840.113549.1.12.1.3'),
      derSeq(derOctet(salt), derInt(iters))
    );
    shroudedKeyDer = derSeq(pbeAlg, derOctet(ct));
  } else {
    const { algIdDer, ciphertext } = await encryptPbes2Aes256Cbc(pkcs8PrivateKeyDer, password);
    shroudedKeyDer = derSeq(algIdDer, derOctet(ciphertext));
  }

  const keyBag = derSeq(
    derOid('1.2.840.113549.1.12.10.1.2'),
    derNode(0xa0, shroudedKeyDer),
    bagAttrsLeaf
  );
  const keySafeContents = derSeq(keyBag);
  const keyContentInfo = derSeq(
    derOid('1.2.840.113549.1.7.1'),
    derNode(0xa0, derOctet(keySafeContents))
  );

  // 2. Cert Bags (Leaf + Intermediate/Root Chain) inside encryptedData
  const buildCertBag = (certDer: Uint8Array, isLeaf: boolean) => {
    const certVal = derSeq(derOid('1.2.840.113549.1.9.22.1'), derNode(0xa0, derOctet(certDer)));
    return isLeaf
      ? derSeq(derOid('1.2.840.113549.1.12.10.1.3'), derNode(0xa0, certVal), bagAttrsLeaf)
      : derSeq(derOid('1.2.840.113549.1.12.10.1.3'), derNode(0xa0, certVal));
  };

  const certSafeContents = derSeq(
    buildCertBag(leafCertDer, true),
    ...caChainDer.map((c) => buildCertBag(c, false))
  );

  let certEncAlg: Uint8Array;
  let certCipher: Uint8Array;
  if (useLegacy3DesForCompat) {
    const salt = new Uint8Array(8);
    crypto.getRandomValues(salt);
    const iters = 2048;
    const key = await pkcs12DeriveBytes(password, salt, iters, 1, 24, 'SHA-1');
    const iv = await pkcs12DeriveBytes(password, salt, iters, 2, 8, 'SHA-1');
    certCipher = tripleDesCbcEncrypt(certSafeContents, key, iv);
    certEncAlg = derSeq(
      derOid('1.2.840.113549.1.12.1.3'),
      derSeq(derOctet(salt), derInt(iters))
    );
  } else {
    const enc = await encryptPbes2Aes256Cbc(certSafeContents, password);
    certEncAlg = enc.algIdDer;
    certCipher = enc.ciphertext;
  }

  const certContentInfo = derSeq(
    derOid('1.2.840.113549.1.7.6'),
    derNode(
      0xa0,
      derSeq(
        derSmallInt(0),
        derSeq(derOid('1.2.840.113549.1.7.1'), certEncAlg, derNode(0x80, certCipher))
      )
    )
  );

  const authSafeBytes = derSeq(keyContentInfo, certContentInfo);
  const authSafeContentInfo = derSeq(
    derOid('1.2.840.113549.1.7.1'),
    derNode(0xa0, derOctet(authSafeBytes))
  );

  // 3. PKCS#12 MacData (HMAC-SHA256)
  const macSalt = new Uint8Array(16);
  crypto.getRandomValues(macSalt);
  const macKey = await pkcs12DeriveBytes(password, macSalt, 2048, 3, 32, 'SHA-256');
  const hmacCryptoKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(macKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const macDigest = new Uint8Array(
    await crypto.subtle.sign('HMAC', hmacCryptoKey, new Uint8Array(authSafeBytes))
  );
  const macData = derSeq(
    derSeq(
      derSeq(derOid('2.16.840.1.101.3.4.2.1'), new Uint8Array([0x05, 0x00])),
      derOctet(macDigest)
    ),
    derOctet(macSalt),
    derInt(2048)
  );

  return derSeq(derSmallInt(3), authSafeContentInfo, macData);
}
