import { clamp, uid } from './shared/text.js';
import { BANK_ORDER } from './domain/banks.js';
import { dedupeEntries, isCashbackCategory, isTaxiCategory } from './domain/categories.js?v=5';
import { THEMES } from './canvas/backgrounds.js';
import { state, DEFAULT_SETTINGS } from './state.js';
import { showToast } from './ui/feedback.js';

const STORAGE_KEY = 'cashbackWallpaper.settings.v1';
const ENTRIES_KEY = 'cashbackWallpaper.entries.v1';
function loadStoredSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      const value = Number(data[key]);
      if (Number.isFinite(value)) state.settings[key] = value;
    }
    state.settings.size = clamp(state.settings.size, 50, 100);
    state.settings.position = clamp(state.settings.position, 0, 100);
    state.settings.font = clamp(state.settings.font, 50, 200);
    if (data.theme === 'custom' || THEMES.some((theme) => theme.id === data.theme)) {
      state.theme = data.theme;
    }
  } catch (error) {
    console.warn('Не удалось прочитать настройки', error);
  }
}

function saveStoredSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state.settings, theme: state.theme }));
  } catch (error) {
    console.warn('Не удалось сохранить настройки', error);
  }
}

function loadStoredEntries() {
  try {
    const entries = JSON.parse(localStorage.getItem(ENTRIES_KEY));
    if (!Array.isArray(entries)) return;
    const restored = entries
      .filter(
        (entry) =>
          entry &&
          BANK_ORDER.includes(entry.bankId) &&
          typeof entry.category === 'string' &&
          entry.category.trim() &&
          Number.isFinite(entry.percent) &&
          entry.percent > 0 &&
          entry.percent <= 100 &&
          isCashbackCategory(entry),
      )
      .map((entry) => ({
        ...entry,
        id: uid(),
        upTo: entry.upTo === true,
        minPercent:
          isTaxiCategory(entry) &&
          !entry.upTo &&
          Number.isFinite(entry.minPercent) &&
          entry.minPercent > 0 &&
          entry.minPercent < entry.percent
            ? entry.minPercent
            : undefined,
        updatedAt:
          Number.isFinite(entry.updatedAt) && entry.updatedAt > 0 && entry.updatedAt <= Date.now()
            ? entry.updatedAt
            : null,
      }));
    state.entries = dedupeEntries(restored, true);
    if (
      state.entries.length !== entries.length ||
      state.entries.some((entry, index) => entry.category !== restored[index].category)
    ) {
      saveEntries();
    }
  } catch (error) {
    console.warn('Не удалось прочитать категории', error);
  }
}

function saveEntries() {
  try {
    const entries = state.entries
      .filter((entry) => entry.category.trim())
      .map(({ bankId, category, percent, minPercent, upTo, updatedAt }) => ({
        bankId,
        category,
        percent,
        minPercent,
        upTo,
        updatedAt,
      }));
    localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    showToast('Не удалось сохранить категории в браузере', true);
  }
}

// A photo can exceed the localStorage quota. Keep the latest photo and its crop together in IndexedDB.
function storedBackground(file) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cashbackWallpaper', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('backgrounds');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('backgrounds', file === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('backgrounds');
      const operation =
        file === null ? store.delete('custom') : file ? store.put(file, 'custom') : store.get('custom');
      db.close();
      tx.oncomplete = () => resolve(operation.result);
      tx.onabort = () => reject(tx.error);
    };
  });
}

export {
  loadStoredSettings,
  saveStoredSettings,
  loadStoredEntries,
  saveEntries,
  storedBackground,
  ENTRIES_KEY,
  STORAGE_KEY,
};
