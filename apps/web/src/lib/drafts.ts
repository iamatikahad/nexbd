'use client';

// Local draft store for the post composer — interim until Oracle-backed drafts ship.
// Text/metadata in localStorage; media blobs in IndexedDB (object URLs don't survive reload).

export interface DraftMedia { id: string; name: string; type: string; }
export interface PostDraft {
  id: string;
  text: string;
  visibility: string;
  media: DraftMedia[];       // metadata only — blobs live in IndexedDB
  createdAt: number;
  updatedAt: number;
}

const LS_KEY = 'nexbd_post_drafts_v1';
const DB_NAME = 'nexbd_drafts';
const STORE = 'media';

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function idbPut(key: string, blob: Blob) {
  const db = await idb();
  return new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function idbGet(key: string): Promise<Blob | undefined> {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readonly');
    const rq = tx.objectStore(STORE).get(key);
    rq.onsuccess = () => res(rq.result as Blob | undefined);
    rq.onerror = () => rej(rq.error);
  });
}

async function idbDel(key: string) {
  const db = await idb();
  return new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

function readAll(): PostDraft[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch { return []; }
}
function writeAll(d: PostDraft[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(d));
}

export function listDrafts(): PostDraft[] {
  return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function draftCount(): number { return readAll().length; }

/** Upsert a draft. Media blobs are stored in IndexedDB keyed by draft+media id. */
export async function saveDraft(text: string, visibility: string, files: File[]): Promise<PostDraft> {
  const drafts = readAll();
  const now = Date.now();
  // reuse most recent draft if composer matches, else create
  const existing = drafts[0];
  const id = existing?.id ?? `d_${now}`;
  const media: DraftMedia[] = [];
  for (let i = 0; i < files.length; i++) {
    const key = `${id}_${i}`;
    await idbPut(key, files[i]).catch(() => {});
    media.push({ id: key, name: files[i].name, type: files[i].type });
  }
  const draft: PostDraft = { id, text, visibility, media, createdAt: existing?.createdAt ?? now, updatedAt: now };
  const rest = drafts.filter((d) => d.id !== id);
  writeAll([draft, ...rest]);
  return draft;
}

export function deleteDraft(id: string) {
  const d = readAll().find((x) => x.id === id);
  writeAll(readAll().filter((x) => x.id !== id));
  if (d) d.media.forEach((m) => idbDel(m.id).catch(() => {}));
}

/** Restore a draft → {text, visibility, files} for the composer. */
export async function restoreDraft(id: string): Promise<{ text: string; visibility: string; files: File[] } | null> {
  const d = readAll().find((x) => x.id === id);
  if (!d) return null;
  const files: File[] = [];
  for (const m of d.media) {
    const blob = await idbGet(m.id).catch(() => undefined);
    if (blob) files.push(new File([blob], m.name, { type: m.type }));
  }
  return { text: d.text, visibility: d.visibility, files };
}

/** Called after a successful post publish — clears the draft + its blobs. */
export function clearDraft(id: string) { deleteDraft(id); }
