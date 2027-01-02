import { $, $$, els } from '../shared/dom.js';
import { escapeHtml } from '../shared/text.js';
import { state } from '../state.js';
import { makeCanvas, loadImageFile } from '../shared/images.js';
import { saveStoredSettings, storedBackground } from '../storage.js?v=4';
import { centeredCrop, drawCover } from '../canvas/crop.js';
import { editCrop } from './crop.js';
import { THEMES, drawBackground } from '../canvas/backgrounds.js';
import { prepareBackground } from '../canvas/render.js';
import { scheduleRender } from '../canvas/export.js';
import { showToast, updateMeta } from './feedback.js';

function updateThemeButtons() {
  const saved = $('#savedBackground');
  if (saved) {
    const background = state.customBackground;
    saved.hidden = !background;
    $('#editBackground').hidden = !background;
    const ctx = saved.querySelector('canvas').getContext('2d');
    if (background) drawCover(ctx, background.image, background.crop);
    else ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  $$('.theme-btn[data-theme]').forEach((button) => {
    const isActive = button.dataset.theme === state.theme;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

function makeThemeThumbnail(themeId) {
  const c = makeCanvas(118, 256);
  const g = c.getContext('2d');
  drawBackground(g, c.width, c.height, themeId);
  return c;
}

function renderThemeGrid() {
  els.themeGrid.innerHTML = '';
  THEMES.forEach((theme) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-btn';
    button.dataset.theme = theme.id;
    button.setAttribute('aria-label', `Фон: ${theme.full}`);
    button.title = theme.full;
    button.innerHTML = `
      <span class="theme-swatch">
        <span class="swatch-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4.2 4.2L19 6.8"/></svg></span>
      </span>
      <span class="theme-name">${escapeHtml(theme.name)}</span>`;
    button.querySelector('.theme-swatch').prepend(makeThemeThumbnail(theme.id));
    button.addEventListener('click', () => selectTheme(theme.id));
    els.themeGrid.appendChild(button);
  });

  const saved = document.createElement('button');
  saved.id = 'savedBackground';
  saved.type = 'button';
  saved.className = 'theme-btn';
  saved.dataset.theme = 'custom';
  saved.setAttribute('aria-label', 'Выбрать сохранённый фон');
  saved.innerHTML = '<span class="theme-swatch"><canvas width="118" height="256"></canvas></span>';
  saved.addEventListener('click', () => selectTheme('custom'));
  els.themeGrid.appendChild(saved);
  updateThemeButtons();
}

async function preparePhoto(file) {
  const { image, url } = await loadImageFile(file);
  try {
    // Keep the full composition, with a bounded resolution and no EXIF metadata.
    const scale = Math.min(1, 4096 / Math.max(image.width, image.height),
      Math.sqrt(8_000_000 / (image.width * image.height)));
    const canvas = makeCanvas(image.width * scale, image.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.94));
    if (!photo) throw new Error('Не удалось подготовить фон');
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function restoreBackground() {
  try {
    const saved = await storedBackground();
    if (!saved) throw new Error('Фон отсутствует');
    // Older versions saved only the cropped image as a Blob.
    const photo = saved instanceof Blob ? saved : saved.photo;
    const crop = saved.crop || centeredCrop;
    state.customBackground = { photo, crop, ...await loadImageFile(photo) };
    if (state.theme === 'custom') selectTheme('custom', false);
    else updateThemeButtons();
  } catch {
    if (state.theme === 'custom') {
      selectTheme('fir');
      showToast('Загрузите свой фон ещё раз', true);
    }
  }
}

function selectTheme(themeId, persist = true) {
  if (themeId === 'custom' && !state.customBackground) {
    els.bgInput.click();
    return;
  }
  state.theme = themeId;
  if (persist) saveStoredSettings();
  updateThemeButtons();
  prepareBackground();
  scheduleRender();
}

function setLockDate() {
  try {
    const formatted = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    els.lockDate.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    els.lockDate.textContent = 'Сегодня';
  }
}

async function chooseBackground(file) {
  if (state.loadingBackground) return;
  state.loadingBackground = true;
  updateMeta();
  let draft;
  try {
    if (file) {
      const photo = await preparePhoto(file);
      draft = { photo, crop: centeredCrop, ...await loadImageFile(photo) };
    } else {
      draft = state.customBackground;
    }
    const crop = await editCrop(draft);
    if (!crop) return;
    await storedBackground({ photo: draft.photo, crop });
    if (file && state.customBackground) URL.revokeObjectURL(state.customBackground.url);
    state.customBackground = { ...draft, crop };
    selectTheme('custom');
    showToast('Свой фон сохранён');
  } catch (error) {
    showToast(error.message || 'Не удалось сохранить фон', true);
  } finally {
    if (file && draft && draft.url !== state.customBackground?.url) URL.revokeObjectURL(draft.url);
    state.loadingBackground = false;
    updateMeta();
  }
}

function bindBackground() {
  $('#editBackground').addEventListener('click', () => chooseBackground());
  $('#uploadBackground').addEventListener('click', () => els.bgInput.click());
  els.bgInput.addEventListener('change', () => {
    const file = els.bgInput.files?.[0];
    els.bgInput.value = '';
    if (file) chooseBackground(file);
  });
}

export { bindBackground, renderThemeGrid, restoreBackground, selectTheme, setLockDate };
