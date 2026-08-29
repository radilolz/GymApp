// Storage durability. IndexedDB lives in the browser's storage sandbox, which Chrome
// is allowed to evict when the device runs low on space - unless the origin is marked
// "persistent". Installed PWAs are normally granted it without a prompt.

/** Ask once for durable storage. Returns true if the data is now protected. */
export async function requestPersistence() {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export const isPersisted = () =>
  (navigator.storage?.persisted ? navigator.storage.persisted() : Promise.resolve(false));

/** { usage, quota } in bytes, or null when the browser will not say. */
export async function estimate() {
  if (!navigator.storage?.estimate) return null;
  try {
    const { usage, quota } = await navigator.storage.estimate();
    return { usage: usage ?? 0, quota: quota ?? 0 };
  } catch {
    return null;
  }
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
