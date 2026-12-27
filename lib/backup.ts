/**
 * Progress lives in this browser only. A backup is every "pinkas-" key,
 * packed as one line of text the student can copy, save or send to themself,
 * and paste back on another device.
 */
export const BACKUP_PREFIX = "pinkas-";
const MARK = "PINKAS1:";

export function packBackup(entries: Record<string, string>) {
  const json = JSON.stringify({ v: 1, at: new Date().toISOString(), data: entries });
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return MARK + btoa(binary);
}

export function unpackBackup(text: string): Record<string, string> {
  const raw = text.trim().replace(/\s+/g, "");
  if (!raw.startsWith(MARK)) throw new Error("זה לא קוד גיבוי של פנקס.");
  let json: string;
  try {
    const binary = atob(raw.slice(MARK.length));
    json = new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    throw new Error("הקוד נקטע או השתנה. כדאי להעתיק אותו שוב, במלואו.");
  }
  let parsed: { v?: number; data?: Record<string, unknown> };
  try {
    parsed = JSON.parse(json) as { v?: number; data?: Record<string, unknown> };
  } catch {
    throw new Error("הקוד נקטע או השתנה. כדאי להעתיק אותו שוב, במלואו.");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("גרסת הגיבוי לא מוכרת.");
  if (parsed.v !== 1 || !parsed.data || typeof parsed.data !== "object") throw new Error("גרסת הגיבוי לא מוכרת.");
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (key.startsWith(BACKUP_PREFIX) && typeof value === "string") out[key] = value;
  }
  if (Object.keys(out).length === 0) throw new Error("הגיבוי ריק. אין מה לשחזר.");
  return out;
}

export function readAll(storage: Pick<Storage, "length" | "key" | "getItem">) {
  const out: Record<string, string> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(BACKUP_PREFIX)) out[key] = storage.getItem(key) ?? "";
  }
  return out;
}

type KeyStore = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

function clearKeys(storage: KeyStore, keep: (key: string) => boolean = () => false) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith(BACKUP_PREFIX) && !keep(key)) storage.removeItem(key);
}

/** Replaces everything saved here with the backup. If it cannot be written, what was here comes back. */
export function restoreAll(storage: KeyStore, entries: Record<string, string>) {
  const before = readAll(storage);
  const write = (data: Record<string, string>) => {
    clearKeys(storage);
    for (const [key, value] of Object.entries(data)) storage.setItem(key, value);
  };
  try {
    write(entries);
  } catch (error) {
    write(before);
    throw error;
  }
}

/** Settings, not progress: they stay after a reset. */
const SETTINGS = ["pinkas-theme", "pinkas-exam-date-v1"];

export function clearProgress(storage: KeyStore) {
  clearKeys(storage, (key) => SETTINGS.includes(key));
}
