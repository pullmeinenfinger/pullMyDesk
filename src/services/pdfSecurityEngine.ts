import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFOperator,
  PDFOperatorNames,
  PDFRawStream,
  PDFRef,
  PDFString,
  PDFWriter,
  StandardFonts,
} from 'pdf-lib';
import type { PdfEncryptionRequest, PdfPermissionsConfig } from '../types/pdf';
import { extractPageSelectableSpans, openPdfForRendering } from './pdfEngine';

/* ============================================================================
 * RFC 1321 MD5 & RC4 Primitives for ISO 32000-1 Standard Security Handler
 * ========================================================================== */
const MD5_K = (() => {
  const k = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    k[i] = Math.floor(0x100000000 * Math.abs(Math.sin(i + 1))) >>> 0;
  }
  return k;
})();

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

function md5(data: Uint8Array): Uint8Array {
  const origLen = data.byteLength;
  const bitLenLo = (origLen << 3) >>> 0;
  const bitLenHi = (origLen >>> 29) >>> 0;

  const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
  const totalLen = origLen + 1 + padLen + 8;
  const buf = new Uint8Array(totalLen);
  buf.set(data, 0);
  buf[origLen] = 0x80;

  const dv = new DataView(buf.buffer);
  dv.setUint32(totalLen - 8, bitLenLo, true);
  dv.setUint32(totalLen - 4, bitLenHi, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const M = new Uint32Array(16);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      M[j] = dv.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }

      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      const s = MD5_S[i];
      const rotated = ((sum << s) | (sum >>> (32 - s))) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotated) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, a0, true);
  outDv.setUint32(4, b0, true);
  outDv.setUint32(8, c0, true);
  outDv.setUint32(12, d0, true);
  return out;
}

function rc4(key: Uint8Array, input: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;

  let j = 0;
  const keyLen = key.length;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % keyLen]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
  }

  const out = new Uint8Array(input.length);
  let x = 0;
  let y = 0;
  for (let k = 0; k < input.length; k++) {
    x = (x + 1) & 0xff;
    y = (y + S[x]) & 0xff;
    const tmp = S[x];
    S[x] = S[y];
    S[y] = tmp;
    out[k] = input[k] ^ S[(S[x] + S[y]) & 0xff];
  }
  return out;
}

const PDF_PAD = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

function padPdfPassword(pwd: string): Uint8Array {
  const raw = new Uint8Array(pwd.length);
  for (let i = 0; i < pwd.length; i++) {
    raw[i] = pwd.charCodeAt(i) & 0xff;
  }
  const out = new Uint8Array(32);
  const copyLen = Math.min(32, raw.length);
  out.set(raw.subarray(0, copyLen), 0);
  if (copyLen < 32) {
    out.set(PDF_PAD.subarray(0, 32 - copyLen), copyLen);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export const DEFAULT_PDF_PERMISSIONS: PdfPermissionsConfig = {
  allowPrinting: true,
  allowHighResPrint: true,
  allowModifying: false,
  allowCopying: false,
  allowAnnotatingAndForms: true,
  allowPageAssembly: false,
};

export function encodePermissionsInt32(p: PdfPermissionsConfig): number {
  // ISO 32000-1 Table 22 (Revision 3): bits 7-8 and 13-32 set to 1 -> base mask 0xFFFFF0C0
  let mask = 0xfffff0c0;
  if (p.allowPrinting) mask |= 1 << 2; // bit 3
  if (p.allowModifying) mask |= 1 << 3; // bit 4
  if (p.allowCopying) mask |= 1 << 4; // bit 5
  if (p.allowAnnotatingAndForms) {
    mask |= 1 << 5; // bit 6
    mask |= 1 << 8; // bit 9 (fill forms)
  }
  mask |= 1 << 9; // bit 10 (accessibility extract)
  if (p.allowPageAssembly) mask |= 1 << 10; // bit 11
  if (p.allowPrinting && p.allowHighResPrint) mask |= 1 << 11; // bit 12
  // Return as signed 32-bit integer (e.g. -4 when all allowed)
  return mask | 0;
}

/**
 * ISO 32000-1 Algorithm 3: Compute `/O` (32-byte Owner value) for Revision 2 or 3.
 */
function computeOwnerKeyO(
  userPwdPadded: Uint8Array,
  ownerPwdPadded: Uint8Array,
  revision: number,
  keyLenBytes: number
): Uint8Array {
  let hash = md5(ownerPwdPadded);
  if (revision >= 3) {
    for (let i = 0; i < 50; i++) hash = md5(hash);
  }
  const rc4Key = hash.subarray(0, keyLenBytes);
  let data = rc4(rc4Key, userPwdPadded);

  if (revision >= 3) {
    const tempKey = new Uint8Array(keyLenBytes);
    for (let i = 1; i <= 19; i++) {
      for (let j = 0; j < keyLenBytes; j++) tempKey[j] = rc4Key[j] ^ i;
      data = rc4(tempKey, data);
    }
  }
  return data;
}

/**
 * ISO 32000-1 Algorithm 2: Compute File Encryption Key (`keyLenBytes` bytes).
 */
function computeFileEncryptionKey(
  userPwdPadded: Uint8Array,
  ownerO: Uint8Array,
  permissionsSigned32: number,
  fileId0: Uint8Array,
  revision: number,
  keyLenBytes: number
): Uint8Array {
  const pBytes = new Uint8Array(4);
  new DataView(pBytes.buffer).setInt32(0, permissionsSigned32, true);

  let hash = md5(concatBytes(userPwdPadded, ownerO, pBytes, fileId0));
  if (revision >= 3) {
    for (let i = 0; i < 50; i++) {
      hash = md5(hash.subarray(0, keyLenBytes));
    }
  }
  return hash.subarray(0, keyLenBytes);
}

/**
 * ISO 32000-1 Algorithm 4 & 5: Compute `/U` (32-byte User value).
 */
function computeUserKeyU(
  fileKey: Uint8Array,
  fileId0: Uint8Array,
  revision: number
): Uint8Array {
  if (revision === 2) {
    return rc4(fileKey, PDF_PAD);
  }
  const hash = md5(concatBytes(PDF_PAD, fileId0));
  let data = rc4(fileKey, hash);
  const tempKey = new Uint8Array(fileKey.length);
  for (let i = 1; i <= 19; i++) {
    for (let j = 0; j < fileKey.length; j++) tempKey[j] = fileKey[j] ^ i;
    data = rc4(tempKey, data);
  }
  const out = new Uint8Array(32);
  out.set(data, 0);
  return out;
}

function deriveObjectRc4Key(
  fileKey: Uint8Array,
  objectNumber: number,
  generationNumber: number
): Uint8Array {
  const extra = new Uint8Array([
    objectNumber & 0xff,
    (objectNumber >>> 8) & 0xff,
    (objectNumber >>> 16) & 0xff,
    generationNumber & 0xff,
    (generationNumber >>> 8) & 0xff,
  ]);
  const digest = md5(concatBytes(fileKey, extra));
  return digest.subarray(0, Math.min(16, fileKey.length + 5));
}

function transformPdfObjectRecursive(obj: PDFObject, objKey: Uint8Array): PDFObject {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    const raw = obj.asBytes();
    const transformed = rc4(objKey, raw);
    return PDFHexString.of(bytesToHex(transformed));
  }

  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const item = obj.get(i);
      if (!(item instanceof PDFRef)) {
        obj.set(i, transformPdfObjectRecursive(item, objKey));
      }
    }
    return obj;
  }

  if (obj instanceof PDFDict) {
    const isSigDict = obj.lookupMaybe(PDFName.of('Type'), PDFName)?.asString() === '/Sig';
    for (const [k, v] of obj.entries()) {
      if (v instanceof PDFRef) continue;
      if (isSigDict && k.asString() === '/Contents') continue;
      obj.set(k, transformPdfObjectRecursive(v, objKey));
    }
    return obj;
  }

  if (obj instanceof PDFRawStream) {
    transformPdfObjectRecursive(obj.dict, objKey);
    const transformedStream = rc4(objKey, obj.contents);
    obj.dict.set(PDFName.of('Length'), PDFNumber.of(transformedStream.byteLength));
    return PDFRawStream.of(obj.dict, transformedStream);
  }

  return obj;
}

/**
 * Encrypts a PDF locally using the ISO 32000-1 Standard 128-bit Security Handler (`V=2, R=3`),
 * setting User Open Password, Owner Master Password, and granular Permissions!
 */
export async function encryptPdfBytes(
  sourceBytes: Uint8Array,
  req: PdfEncryptionRequest
): Promise<Uint8Array> {
  if (!req.userPassword && !req.ownerPassword) {
    throw new Error('Please set an Open Password or Permissions Owner Password.');
  }

  // Step 1: Normalize PDF without object streams so every indirect object has explicit (objNum, genNum)
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const normalizedBytes = await srcDoc.save({ useObjectStreams: false });
  const doc = await PDFDocument.load(normalizedBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const userPadded = padPdfPassword(req.userPassword || '');
  const ownerPadded = padPdfPassword(req.ownerPassword || req.userPassword);
  const pSigned = encodePermissionsInt32(req.permissions);

  const fileId0 = new Uint8Array(16);
  crypto.getRandomValues(fileId0);
  const idHex = bytesToHex(fileId0);

  const revision = 3;
  const keyLenBytes = 16; // 128-bit
  const O = computeOwnerKeyO(userPadded, ownerPadded, revision, keyLenBytes);
  const fileKey = computeFileEncryptionKey(userPadded, O, pSigned, fileId0, revision, keyLenBytes);
  const U = computeUserKeyU(fileKey, fileId0, revision);

  // Encrypt every existing indirect object in-place using its exact (objectNumber, generationNumber)
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const objKey = deriveObjectRc4Key(fileKey, ref.objectNumber, ref.generationNumber);
    const encryptedObj = transformPdfObjectRecursive(obj, objKey);
    doc.context.assign(ref, encryptedObj);
  }

  // Register unencrypted `/Encrypt` dictionary & trailer `/ID`
  const encryptDict = doc.context.obj({
    Filter: 'Standard',
    V: 2,
    R: 3,
    Length: 128,
    P: pSigned,
    O: PDFHexString.of(bytesToHex(O)),
    U: PDFHexString.of(bytesToHex(U)),
  });
  const encryptRef = doc.context.register(encryptDict);
  doc.context.trailerInfo.Encrypt = encryptRef;
  doc.context.trailerInfo.ID = doc.context.obj([
    PDFHexString.of(idHex),
    PDFHexString.of(idHex),
  ]);

  return PDFWriter.forContext(doc.context, Infinity).serializeToBuffer();
}

/**
 * Checks whether raw PDF bytes carry an `/Encrypt` trailer dictionary.
 */
export async function inspectPdfEncryptionState(
  bytes: Uint8Array
): Promise<{ isEncrypted: boolean }> {
  try {
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return { isEncrypted: Boolean(doc.context.trailerInfo.Encrypt) };
  } catch {
    return { isEncrypted: false };
  }
}

/**
 * Permanently unlocks an encrypted PDF once the valid User or Owner password is provided:
 * - Path A: Bit-exact lossless stream decryption for Standard `R=2/R=3` (40–128 bit) PDFs!
 * - Path B: Universal PDF.js decryptor + high-DPI + invisible `3 Tr` text reconstruction for `AES-128 / AES-256 (R=4/R=6)` PDFs!
 */
export async function unlockEncryptedPdfBytes(
  encryptedBytes: Uint8Array,
  password: string
): Promise<{ bytes: Uint8Array; method: 'lossless-stream' | 'universal-reconstructed' }> {
  // Try Path A: Lossless Standard R=2/R=3 Decryption first
  try {
    const doc = await PDFDocument.load(encryptedBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const encRefOrObj = doc.context.trailerInfo.Encrypt;
    const encDict = doc.context.lookupMaybe(encRefOrObj, PDFDict);
    const idArr = doc.context.lookupMaybe(doc.context.trailerInfo.ID, PDFArray);

    if (encDict && idArr && idArr.size() > 0) {
      const V = encDict.lookupMaybe(PDFName.of('V'), PDFNumber)?.asNumber() ?? 0;
      const R = encDict.lookupMaybe(PDFName.of('R'), PDFNumber)?.asNumber() ?? 0;
      const bitLen =
        encDict.lookupMaybe(PDFName.of('Length'), PDFNumber)?.asNumber() ?? (V === 1 ? 40 : 128);
      const P = encDict.lookupMaybe(PDFName.of('P'), PDFNumber)?.asNumber() ?? -4;
      const oObj = encDict.lookup(PDFName.of('O'));
      const uObj = encDict.lookup(PDFName.of('U'));
      const id0Obj = idArr.lookup(0);

      if (
        (V === 1 || V === 2) &&
        (R === 2 || R === 3) &&
        (oObj instanceof PDFString || oObj instanceof PDFHexString) &&
        (uObj instanceof PDFString || uObj instanceof PDFHexString) &&
        (id0Obj instanceof PDFString || id0Obj instanceof PDFHexString)
      ) {
        const O = oObj.asBytes();
        const U = uObj.asBytes();
        const fileId0 = id0Obj.asBytes();
        const keyLenBytes = R === 2 ? 5 : Math.max(5, Math.floor(bitLen / 8));
        const candidatePwd = padPdfPassword(password);

        // 1. Test as User Password
        let matchedKey: Uint8Array | null = null;
        const userKeyAttempt = computeFileEncryptionKey(
          candidatePwd,
          O,
          P | 0,
          fileId0,
          R,
          keyLenBytes
        );
        const expectedU = computeUserKeyU(userKeyAttempt, fileId0, R);
        const checkLen = R === 2 ? 32 : 16;
        let userMatch = true;
        for (let i = 0; i < checkLen; i++) {
          if (expectedU[i] !== U[i]) {
            userMatch = false;
            break;
          }
        }
        if (userMatch) {
          matchedKey = userKeyAttempt;
        } else {
          // 2. Test as Owner Password (ISO Algorithm 7: reverse /O to recover padded User password)
          let hash: Uint8Array = md5(candidatePwd);
          if (R >= 3) {
            for (let i = 0; i < 50; i++) hash = md5(hash);
          }
          const rc4Key = hash.subarray(0, keyLenBytes);
          let data: Uint8Array = new Uint8Array(O);
          if (R >= 3) {
            const tempKey = new Uint8Array(keyLenBytes);
            for (let i = 19; i >= 1; i--) {
              for (let j = 0; j < keyLenBytes; j++) tempKey[j] = rc4Key[j] ^ i;
              data = rc4(tempKey, data);
            }
          }
          const recoveredUserPadded = rc4(rc4Key, data);
          const ownerDerivedFileKey = computeFileEncryptionKey(
            recoveredUserPadded,
            O,
            P | 0,
            fileId0,
            R,
            keyLenBytes
          );
          const verifyU = computeUserKeyU(ownerDerivedFileKey, fileId0, R);
          let ownerMatch = true;
          for (let i = 0; i < checkLen; i++) {
            if (verifyU[i] !== U[i]) {
              ownerMatch = false;
              break;
            }
          }
          if (ownerMatch) {
            matchedKey = ownerDerivedFileKey;
          }
        }

        if (matchedKey) {
          const encRefKey = encRefOrObj instanceof PDFRef ? encRefOrObj.toString() : '';
          for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
            if (ref.toString() === encRefKey) continue;
            const objKey = deriveObjectRc4Key(matchedKey, ref.objectNumber, ref.generationNumber);
            doc.context.assign(ref, transformPdfObjectRecursive(obj, objKey));
          }
          if (encRefOrObj instanceof PDFRef) {
            doc.context.delete(encRefOrObj);
          }
          doc.context.trailerInfo.Encrypt = undefined;
          const unlockedBytes = await PDFWriter.forContext(
            doc.context,
            Infinity
          ).serializeToBuffer();
          return { bytes: unlockedBytes, method: 'lossless-stream' };
        }
      }
    }
  } catch {
    // Fall through to Universal PDF.js Decryptor below
  }

  // Path B: Universal PDF.js Decryptor (handles AES-128 R=4 & AES-256 R=6!)
  const proxy = await openPdfForRendering(encryptedBytes, password);
  try {
    const outDoc = await PDFDocument.create();
    const font = await outDoc.embedFont(StandardFonts.Helvetica);

    for (let p = 1; p <= proxy.numPages; p++) {
      const page = await proxy.getPage(p);
      const vp1 = page.getViewport({ scale: 1 });
      const vpRender = page.getViewport({ scale: 2.6 });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vpRender.width));
      canvas.height = Math.max(1, Math.floor(vpRender.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vpRender }).promise;

      const b64 = canvas.toDataURL('image/jpeg', 0.91).split(',')[1] || '';
      const bin = atob(b64);
      const jpgBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i);

      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([vp1.width, vp1.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: vp1.width, height: vp1.height });

      // Preserve selectable text via invisible `3 Tr` layer
      const spans = await extractPageSelectableSpans(proxy, p - 1);
      if (spans.length > 0) {
        outPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)])
        );
        for (const sp of spans) {
          const safe = sp.text.replace(/[^\x20-\x7e\xa0-\xff]/g, '');
          if (!safe.trim()) continue;
          const x = (sp.leftPercent / 100) * vp1.width;
          const y = vp1.height - (sp.topPercent / 100) * vp1.height - sp.fontSizePx * 0.85;
          outPage.drawText(safe, {
            x,
            y: Math.max(0, y),
            size: Math.max(4, sp.fontSizePx * 0.85),
            font,
            opacity: 0.001,
          });
        }
        outPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)])
        );
      }
    }

    const saved = await outDoc.save({ useObjectStreams: true });
    return { bytes: saved, method: 'universal-reconstructed' };
  } finally {
    await proxy.destroy().catch(() => {});
  }
}
