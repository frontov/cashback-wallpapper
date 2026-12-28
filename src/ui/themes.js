import { $, $$, els } from '../shared/dom.js';
import { escapeHtml } from '../shared/text.js';
import { state } from '../state.js';
import { makeCanvas, loadImageFile } from '../shared/images.js';
import { saveStoredSettings, storedBackground } from '../storage.js';
import { W, H } from '../canvas/dimensions.js';
import { THEMES, drawBackground, drawCover } from '../canvas/backgrounds.js';
import { prepareBackground } from '../canvas/render.js';
import { scheduleRender } from '../canvas/export.js';
import { showToast, updateMeta } from './feedback.js';

function updateThemeButtons() {
  const saved = $('#savedBackground');
  if (saved) {
    saved.hidden = !state.customUrl;
    const image = saved.querySelector('img');
    if (!state.customUrl) image.removeAttribute('src');
    else if (image.src !== state.customUrl) image.src = state.customUrl;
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
  saved.innerHTML = '<span class="theme-swatch"><img alt=""></span>';
  saved.addEventListener('click', () => selectTheme('custom'));
  els.themeGrid.appendChild(saved);
  updateThemeButtons();
}

async function resizeBackground(file) {
  const { image, url } = await loadImageFile(file);
  try {
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    drawCover(ctx, image, W, H);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.94));
    if (!blob) throw new Error('Не удалось подготовить фон');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function applyCustomBackground(file, restoring = false) {
  const background = restoring ? file : await resizeBackground(file);
  const { image, url } = await loadImageFile(background);
  if (restoring && state.customImage) {
    URL.revokeObjectURL(url);
    return;
  }
  if (!restoring) {
    try {
      await storedBackground(background);
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('Не удалось сохранить фон в браузере');
    }
  }
  if (state.customUrl) URL.revokeObjectURL(state.customUrl);
  state.customImage = image;
  state.customUrl = url;
  if (restoring && state.theme !== 'custom') updateThemeButtons();
  else selectTheme('custom');
}

async function restoreBackground() {
  try {
    const file = await storedBackground();
    if (!file) throw new Error('Фон отсутствует');
    await applyCustomBackground(file, true);
  } catch {
    if (state.theme === 'custom' && !state.customImage) {
      selectTheme('fir');
      showToast('Загрузите свой фон ещё раз', true);
    }
  }
}
function selectTheme(themeId, persist = true) {
  if (themeId === 'custom' && !state.customImage) {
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

function bindBackground() {
  $('#uploadBackground').addEventListener('click', () => els.bgInput.click());
  els.bgInput.addEventListener('change', async () => {
    const file = els.bgInput.files?.[0];
    els.bgInput.value = '';
    if (!file || state.loadingBackground) return;
    state.loadingBackground = true;
    updateMeta();
    try {
      await applyCustomBackground(file);
      showToast('Свой фон сохранён');
    } catch (error) {
      showToast(error.message || 'Не удалось сохранить фон', true);
    } finally {
      state.loadingBackground = false;
      updateMeta();
    }
  });
}

export { bindBackground, renderThemeGrid, restoreBackground, selectTheme, setLockDate };
