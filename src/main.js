import { state } from './state.js';
import { updateMeta } from './ui/feedback.js';
import { loadStoredSettings, loadStoredEntries } from './storage.js?v=5';
import { bindDialogs, showHelp, HELP_KEY } from './ui/dialogs.js?v=5';
import { bindUpload } from './ui/upload.js?v=6';
import { bindEntries, renderEntries } from './ui/entries.js?v=5';
import { bindBackground, renderThemeGrid, restoreBackground, setLockDate } from './ui/themes.js?v=5';
import { bindSettings, updateSettingsUI } from './ui/settings.js?v=5';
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
  state.loadingBackground = true;
  restoreBackground().finally(() => {
    state.loadingBackground = false;
    updateMeta();
  });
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
