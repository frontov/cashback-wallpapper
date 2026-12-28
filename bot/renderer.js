import { state } from '../src/state.js';
import { loadImageFile } from '../src/shared/images.js';
import { runQueue } from '../src/ocr/workers.js';
import { recognizeCategories } from '../src/ocr/screenshot.js';
import { dedupeEntries } from '../src/domain/categories.js';
import { centeredCrop } from '../src/canvas/crop.js';
import { renderFrame } from '../src/canvas/render.js';

async function readImage(data) {
  const bytes = Uint8Array.fromBase64(data);
  return loadImageFile(new Blob([bytes], { type: 'image/png' }));
}

async function recognize(data) {
  const { image, url } = await readImage(data);
  try {
    let parsed;
    await runQueue(1, async ({ worker }) => {
      parsed = await recognizeCategories(worker, image);
    });
    state.entries.push(...parsed.entries);
    return parsed.entries.length;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function render({ theme, photo }) {
  state.entries = dedupeEntries(state.entries);
  if (!state.entries.length) return null;
  state.theme = theme;
  if (photo) state.customBackground = { ...await readImage(photo), crop: centeredCrop };
  renderFrame();
  return {
    png: document.querySelector('canvas').toDataURL('image/png').split(',')[1],
    count: state.entries.length,
    hidden: state.lastRender.layout.hiddenCount,
  };
}

window.cashbaker = { recognize, render };
