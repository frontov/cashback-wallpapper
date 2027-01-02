import { els } from '../shared/dom.js';
import { state, DEFAULT_SETTINGS } from '../state.js';
import { saveStoredSettings } from '../storage.js?v=5';
import { showToast } from './feedback.js';
import { scheduleRender } from '../canvas/export.js';

function setRangeFill(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const value = Number(input.value);
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--p', `${percent}%`);
}

function updateSettingsUI() {
  els.sizeRange.value = String(state.settings.size);
  els.positionRange.value = String(state.settings.position);
  els.fontRange.value = String(state.settings.font);
  els.sizeValue.textContent = `${Math.round(state.settings.size)}%`;
  els.positionValue.textContent = `${Math.round(state.settings.position)}%`;
  els.fontValue.textContent = `${Math.round(state.settings.font)}%`;
  [els.sizeRange, els.positionRange, els.fontRange].forEach(setRangeFill);
}

function onSliderInput(key, input, output) {
  state.settings[key] = Number(input.value);
  output.textContent = `${Math.round(state.settings[key])}%`;
  setRangeFill(input);
  saveStoredSettings();
  scheduleRender();
}

function bindSettings() {
  els.sizeRange.addEventListener('input', () => onSliderInput('size', els.sizeRange, els.sizeValue));
  els.positionRange.addEventListener('input', () =>
    onSliderInput('position', els.positionRange, els.positionValue),
  );
  els.fontRange.addEventListener('input', () => onSliderInput('font', els.fontRange, els.fontValue));

  els.resetSettings.addEventListener('click', () => {
    state.settings = { ...DEFAULT_SETTINGS };
    updateSettingsUI();
    saveStoredSettings();
    scheduleRender();
    showToast('Настройки сброшены');
  });
}

export { bindSettings, updateSettingsUI };
