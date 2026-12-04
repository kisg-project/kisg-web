import type { AttendanceKind, AttendanceLiveness } from "@/config/attendance";

export interface QueuedClock {
  clientId: string;
  kind: AttendanceKind;
  lat: number;
  lng: number;
  accuracy: number;
  capturedAt: string;
  liveness: AttendanceLiveness;
  photo: Blob;
  photoPath: string | null;
}

const DB = "kis-absensi";
const STORE = "antrean";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "clientId" });
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Penyimpanan HP tidak bisa dibuka."));
    };
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error("Penyimpanan HP gagal."));
      };
    });
  } finally {
    db.close();
  }
}

export function queueAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export async function saveQueued(item: QueuedClock): Promise<void> {
  await run("readwrite", (store) => store.put(item));
}

export async function listQueued(): Promise<QueuedClock[]> {
  return run("readonly", (store) => store.getAll() as IDBRequest<QueuedClock[]>);
}

export async function removeQueued(clientId: string): Promise<void> {
  await run("readwrite", (store) => store.delete(clientId));
}
