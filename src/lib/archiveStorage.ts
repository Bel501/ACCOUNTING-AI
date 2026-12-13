import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from './firebase';

const DB_NAME = 'accounting_ai_tunisia_vault';
const STORE_NAME = 'archived_originals';

interface StoredArchiveBlob {
  docId: string;
  orgId: string;
  filename: string;
  contentType: string;
  sha256: string;
  retentionUntil: string;
  blob: Blob;
  archivedAt: string;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'docId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveToLocalVault(record: StoredArchiveBlob): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getFromLocalVault(docId: string): Promise<StoredArchiveBlob | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(docId);
      req.onsuccess = () => resolve((req.result as StoredArchiveBlob | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface ArchiveOriginalResult {
  archiveStoragePath: string | null;
  archiveDownloadUrl: string | null;
  storedLocally: boolean;
}

export async function archiveOriginalDocument(params: {
  orgId: string;
  docId: string;
  file: File;
  sha256: string;
  retentionUntil: string;
}): Promise<ArchiveOriginalResult> {
  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120);
  const storagePath = `organizations/${params.orgId}/archives/${params.docId}_${safeName}`;

  await saveToLocalVault({
    docId: params.docId,
    orgId: params.orgId,
    filename: params.file.name,
    contentType: params.file.type || 'application/octet-stream',
    sha256: params.sha256,
    retentionUntil: params.retentionUntil,
    blob: params.file,
    archivedAt: new Date().toISOString(),
  });

  if (auth.currentUser && params.orgId !== 'local-workspace') {
    try {
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, params.file, {
        contentType: params.file.type || 'application/octet-stream',
        customMetadata: {
          organizationId: params.orgId,
          sha256: params.sha256,
          retentionUntil: params.retentionUntil,
        },
      });
      const downloadUrl = await getDownloadURL(storageRef);
      return {
        archiveStoragePath: storagePath,
        archiveDownloadUrl: downloadUrl,
        storedLocally: true,
      };
    } catch {
      // Firebase Storage bucket/CORS may not be provisioned yet; keep local IndexedDB vault + Firestore SHA-256
    }
  }

  return {
    archiveStoragePath: null,
    archiveDownloadUrl: null,
    storedLocally: true,
  };
}

export async function downloadArchivedOriginal(params: {
  docId: string;
  filename: string;
  archiveDownloadUrl?: string | null;
  previewDataUrl?: string | null;
}): Promise<boolean> {
  const localRecord = await getFromLocalVault(params.docId);
  if (localRecord?.blob) {
    const url = URL.createObjectURL(localRecord.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = params.filename || localRecord.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  }

  if (params.archiveDownloadUrl && params.archiveDownloadUrl.startsWith('https://')) {
    const a = document.createElement('a');
    a.href = params.archiveDownloadUrl;
    a.download = params.filename;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }

  if (params.previewDataUrl && params.previewDataUrl.startsWith('data:')) {
    const a = document.createElement('a');
    a.href = params.previewDataUrl;
    a.download = params.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  }

  return false;
}
