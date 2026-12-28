import { MAX_FILE_BYTES } from '../shared/images.js';

// The last import is cached in memory only, and cleared with the list.
let recentOffers = new Map();
async function fileKey(file) {
  if (file.size > MAX_FILE_BYTES) return null;
  try {
    if (window.crypto?.subtle) {
      const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      return `${file.name}:${Array.from(new Uint8Array(hash)).join(',')}`;
    }
    // On HTTP, verify bytes before reusing a result. Only the current tab
    // keeps a reference to the original File, never browser storage.
    const candidate = `${file.name}:${file.size}`;
    const previous = recentOffers.get(candidate)?.file;
    if (previous) {
      const original = new Uint8Array(await previous.arrayBuffer());
      const current = new Uint8Array(await file.arrayBuffer());
      if (!current.every((byte, index) => byte === original[index])) return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

function clearRecentOffers() {
  recentOffers.clear();
}

function replaceRecentOffers(offers) {
  recentOffers = offers;
}

export { fileKey, recentOffers, clearRecentOffers, replaceRecentOffers };
