import type { SavedSignature } from '../types/pdf';
import { loadNativeVaultRaw, saveNativeVaultRaw } from './platformAdapter';
import {
  decryptVaultPayload,
  encryptVaultPayload,
  isEncryptedVaultEnvelope,
  VaultLockedError,
  type EncryptedVaultEnvelope,
} from './encryptedStorageVault';

const DB_NAME = 'localpdf_studio_vault_v1';
const STORE_NAME = 'signatures';
const ENCRYPTED_RECORD_ID = '__encrypted_vault_v2__';

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

interface EncryptedIdbRecord {
  id: string;
  envelope: EncryptedVaultEnvelope;
}

async function readIndexedDbSignatures(): Promise<{
  signatures: SavedSignature[];
  migratedLegacy: boolean;
}> {
  if (typeof indexedDB === 'undefined') {
    return { signatures: [], migratedLegacy: false };
  }
  const db = await openVaultDb();
  const rawRecords = await new Promise<unknown[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as unknown[]) || []);
    req.onerror = () => reject(req.error);
  });
  db.close();

  const encryptedRec = rawRecords.find(
    (r): r is EncryptedIdbRecord =>
      Boolean(r && typeof r === 'object' && (r as EncryptedIdbRecord).id === ENCRYPTED_RECORD_ID)
  );
  if (encryptedRec && isEncryptedVaultEnvelope(encryptedRec.envelope)) {
    const { data } = await decryptVaultPayload<SavedSignature[]>(encryptedRec.envelope);
    const list = Array.isArray(data) ? data : [];
    list.sort((a, b) => b.createdAt - a.createdAt);
    return { signatures: list, migratedLegacy: false };
  }

  // Legacy plaintext IndexedDB records -> return and flag for immediate AES-256-GCM migration
  const legacyItems = rawRecords.filter(
    (r): r is SavedSignature =>
      Boolean(
        r &&
          typeof r === 'object' &&
          typeof (r as SavedSignature).id === 'string' &&
          typeof (r as SavedSignature).dataUrl === 'string'
      )
  );
  legacyItems.sort((a, b) => b.createdAt - a.createdAt);
  return { signatures: legacyItems, migratedLegacy: legacyItems.length > 0 };
}

async function writeEncryptedIndexedDbEnvelope(envelope: EncryptedVaultEnvelope): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    store.put({ id: ENCRYPTED_RECORD_ID, envelope } satisfies EncryptedIdbRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * Loads visual signatures from AES-256-GCM encrypted native AppData / IndexedDB storage.
 * Automatically migrates any legacy plaintext records into AES-256-GCM ciphertext on first load.
 * Throws `VaultLockedError` when Master Passphrase lock is active and locked.
 */
export async function loadSavedSignatures(): Promise<SavedSignature[]> {
  const nativeRaw = await loadNativeVaultRaw();
  if (nativeRaw !== null) {
    try {
      const { data, wasLegacyPlaintext } = await decryptVaultPayload<SavedSignature[]>(nativeRaw);
      const list = Array.isArray(data) ? data : [];
      list.sort((a, b) => b.createdAt - a.createdAt);
      if (wasLegacyPlaintext && list.length > 0) {
        await persistSignatures(list);
      }
      return list;
    } catch (err) {
      if (err instanceof VaultLockedError) throw err;
      // Fallback to IndexedDB if native file was empty/corrupt
    }
  }

  const { signatures, migratedLegacy } = await readIndexedDbSignatures();
  if (migratedLegacy) {
    await persistSignatures(signatures);
  }
  return signatures;
}

/**
 * Encrypts all visual signatures with AES-256-GCM (fresh 96-bit IV per write)
 * before writing to native AppData (`signatures_vault.json`) and IndexedDB.
 */
export async function persistSignatures(signatures: SavedSignature[]): Promise<EncryptedVaultEnvelope> {
  const envelope = await encryptVaultPayload(signatures);
  const serialized = JSON.stringify(envelope);
  await saveNativeVaultRaw(serialized);
  await writeEncryptedIndexedDbEnvelope(envelope);
  return envelope;
}

/**
 * Crops excess transparent whitespace around a drawn/processed canvas so the
 * resulting signature stamp hugs the ink tightly.
 */
export function trimCanvasToInk(
  sourceCanvas: HTMLCanvasElement,
  padding = 12
): { dataUrl: string; aspectRatio: number } | null {
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = sourceCanvas;
  const { data } = ctx.getImageData(0, 0, width, height);

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasInk = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 15) {
        hasInk = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!hasInk) return null;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return null;
  outCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  return {
    dataUrl: out.toDataURL('image/png'),
    aspectRatio: cropW / Math.max(1, cropH),
  };
}

/**
 * Renders typed signature text into a crisp transparent PNG data URL.
 */
export function renderTypedSignature(
  text: string,
  inkColor: string,
  fontStyle: 'cursive' | 'serif-italic' | 'mono-sign'
): { dataUrl: string; aspectRatio: number } | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 260;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const fontMap: Record<typeof fontStyle, string> = {
    cursive: 'italic 76px "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive',
    'serif-italic': 'italic 68px Georgia, "Times New Roman", serif',
    'mono-sign': '600 58px "Courier New", monospace',
  };

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = inkColor;
  ctx.font = fontMap[fontStyle];
  ctx.textBaseline = 'middle';
  ctx.fillText(trimmed, 36, canvas.height / 2);

  return trimCanvasToInk(canvas, 14);
}

/**
 * Converts a photo/scan of a signature on white/gray paper into a clean
 * transparent-background ink stamp.
 */
export function extractSignatureFromImage(
  file: File,
  inkColor: string
): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image'));
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Parse target hex ink color (#rrggbb)
        const hex = inkColor.replace('#', '');
        const tr = parseInt(hex.slice(0, 2), 16) || 15;
        const tg = parseInt(hex.slice(2, 4), 16) || 23;
        const tb = parseInt(hex.slice(4, 6), 16) || 42;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const a = d[i + 3];
          if (a < 20) continue;

          // Perceived luminance (paper is bright > ~185, ink is dark)
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 190) {
            d[i + 3] = 0;
          } else {
            const strength = Math.min(1, (190 - lum) / 110);
            d[i] = tr;
            d[i + 1] = tg;
            d[i + 2] = tb;
            d[i + 3] = Math.round(strength * 255);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(trimCanvasToInk(canvas, 12));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}


/* Phase 7: AES-256-GCM Encrypted Cross-Device Signature Vault Sync (.pdfvault) */
function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveVaultAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function exportEncryptedSignatureVault(
  signatures: SavedSignature[],
  passphrase: string
): Promise<string> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Please choose a passphrase of at least 4 characters.');
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveVaultAesKey(passphrase, salt);
  const plainBytes = new TextEncoder().encode(
    JSON.stringify({ version: 1, exportedAt: Date.now(), signatures })
  );
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);

  return JSON.stringify(
    {
      magic: 'LOCALPDF_VAULT_V1',
      kdf: 'PBKDF2-SHA256-120K',
      cipher: 'AES-256-GCM',
      saltB64: bytesToBase64(salt),
      ivB64: bytesToBase64(iv),
      dataB64: bytesToBase64(new Uint8Array(cipherBuf)),
    },
    null,
    2
  );
}

export async function importEncryptedSignatureVault(
  envelopeJson: string,
  passphrase: string
): Promise<SavedSignature[]> {
  let parsed: {
    magic?: string;
    saltB64?: string;
    ivB64?: string;
    dataB64?: string;
  };
  try {
    parsed = JSON.parse(envelopeJson);
  } catch {
    throw new Error('Invalid .pdfvault file format.');
  }

  if (
    parsed.magic !== 'LOCALPDF_VAULT_V1' ||
    !parsed.saltB64 ||
    !parsed.ivB64 ||
    !parsed.dataB64
  ) {
    throw new Error('Unrecognized vault backup header.');
  }

  try {
    const salt = base64ToBytes(parsed.saltB64);
    const iv = base64ToBytes(parsed.ivB64);
    const cipherBytes = base64ToBytes(parsed.dataB64);
    const key = await deriveVaultAesKey(passphrase, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    const decoded = JSON.parse(new TextDecoder().decode(plainBuf));
    if (!Array.isArray(decoded?.signatures)) {
      throw new Error('Malformed vault payload.');
    }
    return decoded.signatures as SavedSignature[];
  } catch {
    throw new Error('Decryption failed — incorrect passphrase or corrupted backup file.');
  }
}
