import { state } from './state.js';
import { updateMeta } from './ui/feedback.js';
import { loadStoredSettings, loadStoredEntries } from './storage.js';
import { bindDialogs, showHelp, HELP_KEY } from './ui/dialogs.js';
import { bindUpload } from './ui/upload.js';
import { bindEntries, renderEntries } from './ui/entries.js';
import { bindBackground, renderThemeGrid, restoreBackground, setLockDate } from './ui/themes.js';
import { bindSettings, updateSettingsUI } from './ui/settings.js';
import { bindDownloads } from './ui/download.js';
import { prepareBackground, renderWallpaper } from './canvas/render.js';
import { scheduleBlobCache, scheduleRender } from './canvas/export.js';

function init() {
  bindDialogs();
  bindUpload();
  bindEntries();
  bindBackground();
  bindSettings();
  bindDownloads();
  loadStoredSettings();
  loadStoredEntries();
  try {
    if (!localStorage.getItem(HELP_KEY) && !state.entries.length) showHelp();
  } catch {
    // Do not block the editor if storage is unavailable.
  }
  if (state.theme === 'custom') {
    state.loadingBackground = true;
    restoreBackground().finally(() => {
      state.loadingBackground = false;
      updateMeta();
    });
  } else {
    restoreBackground();
  }
  updateSettingsUI();
  setLockDate();
  renderEntries();
  renderThemeGrid();
  prepareBackground();
  renderWallpaper();
  scheduleBlobCache();
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => scheduleRender()).catch(() => {});
  }
}

init();
