import { els } from '../shared/dom.js';
import { state } from '../state.js';
import { renderWallpaper } from './render.js';

let blobTimer = 0;
let renderRAF = 0;
function scheduleRender() {
  state.renderVersion += 1;
  if (renderRAF) return;
  renderRAF = window.requestAnimationFrame(() => {
    renderRAF = 0;
    renderWallpaper();
    scheduleBlobCache();
  });
}

function flushRender() {
  if (renderRAF) {
    window.cancelAnimationFrame(renderRAF);
    renderRAF = 0;
  }
  renderWallpaper();
}

function ensureBlob() {
  if (state.cachedBlob && state.blobVersion === state.renderVersion) {
    return Promise.resolve(state.cachedBlob);
  }
  if (state.activeBlobJob && state.activeBlobJob.version === state.renderVersion) {
    return state.activeBlobJob.promise;
  }
  const version = state.renderVersion;
  const promise = new Promise((resolve, reject) => {
    els.canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Не удалось создать PNG'));
        return;
      }
      if (version === state.renderVersion) {
        state.cachedBlob = blob;
        state.blobVersion = version;
      }
      resolve(blob);
    }, 'image/png');
  });
  state.activeBlobJob = { version, promise };
  promise
    .finally(() => {
      if (state.activeBlobJob?.version === version) state.activeBlobJob = null;
    })
    .catch(() => {});
  return promise;
}

function scheduleBlobCache() {
  window.clearTimeout(blobTimer);
  blobTimer = window.setTimeout(() => {
    ensureBlob().catch((error) => console.warn('PNG cache', error));
  }, 320);
}

export { scheduleRender, flushRender, ensureBlob, scheduleBlobCache };
