import { invoke } from '@tauri-apps/api/core';
import type { CompressionOptions, SavedSignature } from '../types/pdf';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function getPlatformLabel(): string {
  if (!isTauriRuntime()) return 'Web Browser (Local)';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'Android App (Tauri Local)';
  if (ua.includes('win')) return 'Windows App (Tauri Local)';
  return 'Desktop App (Tauri Local)';
}

export async function loadNativeVaultRaw(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    const raw = await invoke<string>('load_signature_vault');
    return raw || '[]';
  } catch (err) {
    console.warn('Native vault read fallback to IndexedDB:', err);
    return null;
  }
}

export async function saveNativeVaultRaw(payloadJson: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    await invoke('save_signature_vault', {
      payload: payloadJson,
    });
    return true;
  } catch (err) {
    console.warn('Native vault write fallback to IndexedDB:', err);
    return false;
  }
}

export async function loadNativeVault(): Promise<SavedSignature[] | null> {
  const raw = await loadNativeVaultRaw();
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSignature[]) : null;
  } catch {
    return null;
  }
}

export async function saveNativeVault(signatures: SavedSignature[]): Promise<boolean> {
  return saveNativeVaultRaw(JSON.stringify(signatures));
}

export interface RustCompressResponse {
  bytes: number[];
  images_processed: number;
  duplicates_removed: number;
}

export async function optimizePdfViaRust(
  bytes: Uint8Array,
  options: CompressionOptions
): Promise<{
  bytes: Uint8Array;
  imagesProcessed: number;
  duplicatesRemoved: number;
} | null> {
  if (!isTauriRuntime() || options.rasterizePages) return null;
  try {
    const res = await invoke<RustCompressResponse>('compress_pdf_bytes', {
      bytes: Array.from(bytes),
      maxDpi: Math.round(options.maxDpi),
      jpegQuality: Math.round(options.jpegQuality * 100),
      grayscale: options.grayscale,
      stripMetadata: options.stripMetadata,
      deduplicateStreams: options.deduplicateStreams,
      losslessOnly: options.preset === 'light',
    });
    return {
      bytes: new Uint8Array(res.bytes),
      imagesProcessed: res.images_processed,
      duplicatesRemoved: res.duplicates_removed,
    };
  } catch (err) {
    console.warn('Rust PDF optimizer fallback to local JS engine:', err);
    return null;
  }
}


export interface NativeOpenedFile {
  name: string;
  ext: string;
  bytes: Uint8Array;
}

export async function consumeNativeStartupFile(): Promise<NativeOpenedFile | null> {
  if (!isTauriRuntime()) return null;
  try {
    const res = await invoke<{ name: string; ext: string; bytes: number[] } | null>(
      'consume_startup_open_file'
    );
    if (!res || !res.bytes) return null;
    return {
      name: res.name,
      ext: res.ext,
      bytes: new Uint8Array(res.bytes),
    };
  } catch (err) {
    console.warn('Startup file check skipped:', err);
    return null;
  }
}


/* ============================================================================
 * Phase 21 — Local Disk Folder Sync (Native Tauri OS FS + Web FS Access API)
 * ========================================================================== */
export interface LedgerDiskSyncFile {
  relPath: string;
  bytes: Uint8Array;
}

export interface WebDirectoryHandleLike {
  name: string;
  getDirectoryHandle: (
    name: string,
    opts?: { create?: boolean }
  ) => Promise<WebDirectoryHandleLike>;
  getFileHandle: (
    name: string,
    opts?: { create?: boolean }
  ) => Promise<{
    getFile: () => Promise<File>;
    createWritable: () => Promise<{
      write: (data: Uint8Array) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
  entries?: () => AsyncIterable<[string, { kind: 'file' | 'directory'; getFile?: () => Promise<File> }]>;
}

export function isWebDirectorySyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export async function pickWebSyncDirectory(): Promise<WebDirectoryHandleLike | null> {
  if (!isWebDirectorySyncSupported()) return null;
  try {
    const picker = (
      window as unknown as {
        showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<WebDirectoryHandleLike>;
      }
    ).showDirectoryPicker;
    return await picker({ mode: 'readwrite' });
  } catch {
    return null;
  }
}

export async function getNativeDefaultLedgerDir(workspaceSlug: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string>('get_default_ledger_sync_dir', { workspaceSlug });
  } catch (err) {
    console.warn('Could not resolve native ledger dir:', err);
    return null;
  }
}

export async function writeNativeLedgerFolder(
  dirPath: string,
  files: LedgerDiskSyncFile[]
): Promise<{ folderPath: string; writtenFiles: number; backupCount: number }> {
  const res = await invoke<{
    folder_path: string;
    written_files: number;
    backup_count: number;
  }>('write_ledger_folder_sync', {
    dirPath,
    files: files.map((f) => ({ rel_path: f.relPath, bytes: Array.from(f.bytes) })),
  });
  return {
    folderPath: res.folder_path,
    writtenFiles: res.written_files,
    backupCount: res.backup_count,
  };
}

export async function readNativeLedgerFolder(
  dirPath: string
): Promise<{ folderPath: string; files: LedgerDiskSyncFile[] }> {
  const res = await invoke<{
    folder_path: string;
    files: { rel_path: string; bytes: number[] }[];
  }>('read_ledger_folder_sync', { dirPath });
  return {
    folderPath: res.folder_path,
    files: res.files.map((f) => ({ relPath: f.rel_path, bytes: new Uint8Array(f.bytes) })),
  };
}

export async function writeWebLedgerFolder(
  rootHandle: WebDirectoryHandleLike,
  files: LedgerDiskSyncFile[]
): Promise<{ folderName: string; writtenFiles: number; backupCount: number }> {
  let writtenFiles = 0;
  let backupCount = 0;

  for (const f of files) {
    const parts = f.relPath.split('/').filter(Boolean);
    if (parts.length === 0) continue;
    let dir = rootHandle;
    for (let i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i], { create: true });
    }
    const fileName = parts[parts.length - 1];

    // Atomic .bak snapshot for core CSV/JSON files before overwriting
    if (parts.length === 1 && (fileName === 'entities.csv' || fileName === 'ledger.csv' || fileName === 'schema.json')) {
      try {
        const existingFh = await dir.getFileHandle(fileName, { create: false });
        const existingBytes = new Uint8Array(await (await existingFh.getFile()).arrayBuffer());
        const bakFh = await dir.getFileHandle(`${fileName}.bak`, { create: true });
        const bakW = await bakFh.createWritable();
        await bakW.write(existingBytes);
        await bakW.close();
        backupCount++;
      } catch {
        // first sync — no existing file to back up
      }
    }

    const fh = await dir.getFileHandle(fileName, { create: true });
    const writable = await fh.createWritable();
    await writable.write(new Uint8Array(f.bytes));
    await writable.close();
    writtenFiles++;
  }

  return { folderName: rootHandle.name, writtenFiles, backupCount };
}

export async function readWebLedgerFolder(
  rootHandle: WebDirectoryHandleLike
): Promise<LedgerDiskSyncFile[]> {
  const out: LedgerDiskSyncFile[] = [];
  for (const coreName of ['schema.json', 'entities.csv', 'ledger.csv']) {
    try {
      const fh = await rootHandle.getFileHandle(coreName, { create: false });
      const file = await fh.getFile();
      out.push({ relPath: coreName, bytes: new Uint8Array(await file.arrayBuffer()) });
    } catch {
      // optional file
    }
  }
  try {
    const docsDir = await rootHandle.getDirectoryHandle('docs', { create: false });
    if (docsDir.entries) {
      for await (const [name, handle] of docsDir.entries()) {
        if (handle.kind === 'file' && handle.getFile && name.toLowerCase().endsWith('.pdf')) {
          const f = await handle.getFile();
          out.push({ relPath: `docs/${name}`, bytes: new Uint8Array(await f.arrayBuffer()) });
        }
      }
    }
  } catch {
    // docs subfolder optional
  }
  return out;
}
