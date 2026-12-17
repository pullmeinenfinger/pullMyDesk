import type { VaultEncryptionStatus } from '../types/pdf';

const KEYSTORE_DB_NAME = 'localpdf_studio_keystore_v1';
const KEYSTORE_STORE_NAME = 'keys';
const DEVICE_KEY_RECORD_ID = 'device-master-aes256-v2';
const PASSPHRASE_META_STORAGE_KEY = 'localpdf_vault_lock_meta_v2';
const PBKDF2_ITERATIONS = 210_000;
const PASSPHRASE_SENTINEL = 'LOCALPDF_VAULT_PASSPHRASE_VERIFIED_V2';

export interface EncryptedVaultEnvelope {
  magic: 'LOCALPDF_ENC_VAULT_V2';
  cipher: 'AES-256-GCM';
  keyMode: 'device-key' | 'passphrase';
  kdf: 'non-extractable-device-aes256' | 'PBKDF2-SHA256-210K';
  saltB64?: string;
  ivB64: string;
  ciphertextB64: string;
  updatedAt: number;
}

interface PassphraseLockMeta {
  enabled: true;
  kdf: 'PBKDF2-SHA256-210K';
  saltB64: string;
  verifierIvB64: string;
  verifierCipherB64: string;
  enabledAt: number;
}

export class VaultLockedError extends Error {
  constructor(message = 'Signature & Certificate Vault is locked. Enter your Master Passphrase to unlock.') {
    super(message);
    this.name = 'VaultLockedError';
  }
}

// Volatile RAM-only keys (cleared immediately on lockVault() or page close)
let memoryFallbackDeviceKey: CryptoKey | null = null;
let unlockedPassphraseKey: CryptoKey | null = null;
let unlockedPassphraseSaltB64: string | null = null;
let memoryLockMetaFallback: PassphraseLockMeta | null = null;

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

function readPassphraseLockMeta(): PassphraseLockMeta | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(PASSPHRASE_META_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PassphraseLockMeta;
      if (parsed && parsed.enabled && parsed.saltB64 && parsed.verifierCipherB64) {
        return parsed;
      }
      return null;
    }
  } catch {
    // ignore storage errors
  }
  return memoryLockMetaFallback;
}

function writePassphraseLockMeta(meta: PassphraseLockMeta | null): void {
  memoryLockMetaFallback = meta;
  try {
    if (typeof localStorage !== 'undefined') {
      if (meta) {
        localStorage.setItem(PASSPHRASE_META_STORAGE_KEY, JSON.stringify(meta));
      } else {
        localStorage.removeItem(PASSPHRASE_META_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

async function openKeystoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEYSTORE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE_NAME)) {
        db.createObjectStore(KEYSTORE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Retrieves or generates a non-extractable (`extractable: false`) AES-256-GCM
 * device master key stored directly as a CryptoKey handle in IndexedDB.
 * Raw key material can never be read out to localStorage or disk files.
 */
async function getOrCreateDeviceSealingKey(): Promise<CryptoKey> {
  if (typeof indexedDB === 'undefined') {
    if (!memoryFallbackDeviceKey) {
      memoryFallbackDeviceKey = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    }
    return memoryFallbackDeviceKey;
  }

  try {
    const db = await openKeystoreDb();
    const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
      const tx = db.transaction(KEYSTORE_STORE_NAME, 'readonly');
      const req = tx.objectStore(KEYSTORE_STORE_NAME).get(DEVICE_KEY_RECORD_ID);
      req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
      req.onerror = () => reject(req.error);
    });
    if (existing) {
      db.close();
      return existing;
    }

    const freshKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEYSTORE_STORE_NAME, 'readwrite');
      tx.objectStore(KEYSTORE_STORE_NAME).put(freshKey, DEVICE_KEY_RECORD_ID);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return freshKey;
  } catch {
    if (!memoryFallbackDeviceKey) {
      memoryFallbackDeviceKey = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    }
    return memoryFallbackDeviceKey;
  }
}

export async function derivePassphraseAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function getVaultEncryptionStatus(): VaultEncryptionStatus {
  const meta = readPassphraseLockMeta();
  if (!meta) {
    return {
      mode: 'device-key',
      cipher: 'AES-256-GCM',
      kdf: 'Non-Extractable Device Key',
      isLocked: false,
    };
  }
  if (unlockedPassphraseKey) {
    return {
      mode: 'passphrase-unlocked',
      cipher: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256-210K',
      isLocked: false,
    };
  }
  return {
    mode: 'passphrase-locked',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-210K',
    isLocked: true,
  };
}

export function isEncryptedVaultEnvelope(value: unknown): value is EncryptedVaultEnvelope {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<EncryptedVaultEnvelope>;
  return (
    v.magic === 'LOCALPDF_ENC_VAULT_V2' &&
    v.cipher === 'AES-256-GCM' &&
    typeof v.ivB64 === 'string' &&
    typeof v.ciphertextB64 === 'string'
  );
}

/**
 * Encrypts any JSON-serializable payload with AES-256-GCM and a fresh 96-bit random IV.
 * Uses the active Master Passphrase key when passphrase lock is enabled, otherwise uses
 * the automatic non-extractable Device Sealing Key.
 */
export async function encryptVaultPayload<T>(payload: T): Promise<EncryptedVaultEnvelope> {
  const meta = readPassphraseLockMeta();
  let key: CryptoKey;
  let keyMode: 'device-key' | 'passphrase';
  let kdf: 'non-extractable-device-aes256' | 'PBKDF2-SHA256-210K';
  let saltB64: string | undefined;

  if (meta) {
    if (!unlockedPassphraseKey || !unlockedPassphraseSaltB64) {
      throw new VaultLockedError();
    }
    key = unlockedPassphraseKey;
    keyMode = 'passphrase';
    kdf = 'PBKDF2-SHA256-210K';
    saltB64 = unlockedPassphraseSaltB64;
  } else {
    key = await getOrCreateDeviceSealingKey();
    keyMode = 'device-key';
    kdf = 'non-extractable-device-aes256';
  }

  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);

  return {
    magic: 'LOCALPDF_ENC_VAULT_V2',
    cipher: 'AES-256-GCM',
    keyMode,
    kdf,
    ...(saltB64 ? { saltB64 } : {}),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuf)),
    updatedAt: Date.now(),
  };
}

/**
 * Decrypts an `EncryptedVaultEnvelope` (or detects legacy plaintext data so the caller
 * can transparently re-encrypt and migrate it to AES-256-GCM on disk).
 */
export async function decryptVaultPayload<T>(
  rawJsonOrObject: string | unknown
): Promise<{ data: T; wasLegacyPlaintext: boolean }> {
  const parsed: unknown =
    typeof rawJsonOrObject === 'string' ? JSON.parse(rawJsonOrObject) : rawJsonOrObject;

  if (!isEncryptedVaultEnvelope(parsed)) {
    return { data: parsed as T, wasLegacyPlaintext: true };
  }

  let key: CryptoKey;
  if (parsed.keyMode === 'passphrase') {
    if (!unlockedPassphraseKey) {
      throw new VaultLockedError();
    }
    key = unlockedPassphraseKey;
  } else {
    key = await getOrCreateDeviceSealingKey();
  }

  const iv = base64ToBytes(parsed.ivB64);
  const ciphertext = base64ToBytes(parsed.ciphertextB64);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  const decoded = JSON.parse(new TextDecoder().decode(plainBuf)) as T;
  return { data: decoded, wasLegacyPlaintext: false };
}

/**
 * Activates Master Passphrase protection (PBKDF2-SHA256 210K + AES-256-GCM)
 * and keeps the derived key unlocked in volatile RAM until `lockVault()` is called.
 */
export async function enableMasterPassphraseMode(passphrase: string): Promise<void> {
  if (!passphrase || passphrase.length < 6) {
    throw new Error('Master Vault Passphrase must be at least 6 characters.');
  }
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await derivePassphraseAesKey(passphrase, salt);
  const verifierBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(PASSPHRASE_SENTINEL)
  );

  const saltB64 = bytesToBase64(salt);
  writePassphraseLockMeta({
    enabled: true,
    kdf: 'PBKDF2-SHA256-210K',
    saltB64,
    verifierIvB64: bytesToBase64(iv),
    verifierCipherB64: bytesToBase64(new Uint8Array(verifierBuf)),
    enabledAt: Date.now(),
  });

  unlockedPassphraseKey = key;
  unlockedPassphraseSaltB64 = saltB64;
}

/**
 * Unlocks a passphrase-protected vault by verifying the entered passphrase
 * against the stored AES-256-GCM sentinel.
 */
export async function unlockVaultWithMasterPassphrase(passphrase: string): Promise<void> {
  const meta = readPassphraseLockMeta();
  if (!meta) return;
  const salt = base64ToBytes(meta.saltB64);
  const key = await derivePassphraseAesKey(passphrase, salt);
  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(meta.verifierIvB64) },
      key,
      base64ToBytes(meta.verifierCipherB64)
    );
    if (new TextDecoder().decode(plainBuf) !== PASSPHRASE_SENTINEL) {
      throw new Error('Invalid sentinel');
    }
  } catch {
    throw new Error('Incorrect Master Vault Passphrase.');
  }
  unlockedPassphraseKey = key;
  unlockedPassphraseSaltB64 = meta.saltB64;
}

/**
 * Immediately clears the in-memory passphrase key so vaults remain ciphertext-only until unlocked.
 */
export function lockVaultSession(): void {
  unlockedPassphraseKey = null;
  unlockedPassphraseSaltB64 = null;
}

/**
 * Verifies the current passphrase and switches back to automatic Non-Extractable Device Key encryption.
 */
export async function disableMasterPassphraseMode(currentPassphrase: string): Promise<void> {
  await unlockVaultWithMasterPassphrase(currentPassphrase);
  writePassphraseLockMeta(null);
  unlockedPassphraseKey = null;
  unlockedPassphraseSaltB64 = null;
}

/**
 * Resets vault lock metadata (only for automated tests or explicit user vault wipe).
 */
export function resetVaultLockForTests(): void {
  writePassphraseLockMeta(null);
  unlockedPassphraseKey = null;
  unlockedPassphraseSaltB64 = null;
  memoryFallbackDeviceKey = null;
}
