import { useCallback, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { validateBackup } from './validation';

type Snapshot = Record<string, unknown>;
const listeners = new Set<() => void>();
let values: Snapshot = Object.create(null);
let database: IDBDatabase | undefined;
let persistenceError = '';
let queue = Promise.resolve();

function notify() {
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function reportStorageError(error: unknown) {
  persistenceError = error instanceof DOMException && error.name === 'QuotaExceededError'
    ? 'O armazenamento do aparelho está cheio. Exporte um backup e libere espaço.'
    : 'Não foi possível salvar no aparelho. Exporte um backup antes de fechar o app.';
  notify();
}
export function useStorageError() {
  return useSyncExternalStore(subscribe, () => persistenceError);
}
export async function initializeStore() {
  try {
    database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('meu-ritmo', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('records');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Banco ocupado'));
    });
    const db = database;
    values = await new Promise<Snapshot>((resolve, reject) => {
      const request = db.transaction('records').objectStore('records').openCursor();
      const result: Snapshot = Object.create(null);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve(result);
        result[String(cursor.key)] = cursor.value;
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  } catch (error) {
    reportStorageError(error);
  }
}
function persist(changes: Snapshot, replace = false) {
  const write = queue.then(async () => {
    if (!database) throw new Error('Armazenamento indisponível');
    const db = database;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('records', 'readwrite');
      const records = transaction.objectStore('records');
      if (replace) records.clear();
      for (const [key, value] of Object.entries(changes)) records.put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  });
  queue = write.catch(reportStorageError);
  return write;
}
export function updateStored(changes: Snapshot) {
  values = { ...values, ...changes };
  void persist(changes).catch(() => undefined);
  notify();
}
export function useStored<T>(key: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const value = useSyncExternalStore(subscribe, () => values[key] as T | undefined);
  const update = useCallback<Dispatch<SetStateAction<T>>>((action) => {
    const next = action instanceof Function ? action((values[key] as T | undefined) ?? fallback) : action;
    updateStored({ [key]: next });
  }, [key, fallback]);
  return [value ?? fallback, update];
}
export function exportBackup() {
  return JSON.stringify({ app: 'meu-ritmo', version: 1, data: values }, null, 2);
}
export async function importBackup(input: string) {
  const next = validateBackup(input);
  await persist(next, true);
  values = next;
  notify();
}
export async function clearData() {
  const empty = Object.create(null) as Snapshot;
  await persist(empty, true);
  values = empty;
  notify();
}
