import { get, set, del, createStore, type UseStore } from "idb-keyval";

export type ProfileCredentials = {
  username: string;
  token: string;
};

const KEY = "credentials";
let store: UseStore | null = null;

function getStore(): UseStore {
  if (!store) store = createStore("insta-preview-creds", "v1");
  return store;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = globalThis.setTimeout(() => reject(new Error("idb-timeout")), ms);
    promise.then(
      (v) => {
        globalThis.clearTimeout(t);
        resolve(v);
      },
      (e) => {
        globalThis.clearTimeout(t);
        reject(e);
      },
    );
  });
}

export async function loadCredentials(): Promise<ProfileCredentials | null> {
  if (typeof indexedDB === "undefined") return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return (await withTimeout(get<ProfileCredentials>(KEY, getStore()), 1500)) ?? null;
    } catch {
      // HMR can leave idb-keyval's open() promise hung; drop the singleton and retry once.
      store = null;
    }
  }
  return null;
}

export async function saveCredentials(creds: ProfileCredentials): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await set(KEY, creds, getStore());
}

export async function clearCredentials(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await del(KEY, getStore());
}
