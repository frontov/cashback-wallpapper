import { $, els } from '../shared/dom.js';
import { state, DEFAULT_SETTINGS } from '../state.js';
import { escapeHtml, uid, normalizeSpace } from '../shared/text.js';
import { BANKS, BANK_ORDER, bankById } from '../domain/banks.js';
import { isTaxiCategory } from '../domain/categories.js?v=5';
import { formatRate, parseRateInput } from '../domain/rates.js';
import { saveEntries, storedBackground, ENTRIES_KEY, STORAGE_KEY } from '../storage.js?v=5';
import { clearRecentOffers } from '../ocr/cache.js';
import { bankIcon } from '../canvas/bank-icons.js';
import { scheduleRender } from '../canvas/export.js';
import { showToast, updateMeta } from './feedback.js';
import { selectTheme } from './themes.js?v=5';
import { updateSettingsUI } from './settings.js?v=5';

function bankSelectMarkup(entry) {
  const bank = bankById(entry.bankId);
  return `
    <label class="bank-cell" title="Банк: ${escapeHtml(bank.name)}">
      <img class="bank-glyph" src="${bankIcon(bank.id).url}" width="28" height="28" alt="">
      <span class="bank-label">${escapeHtml(bank.short)}</span>
      <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>
      <select class="bank-select" aria-label="Банк для категории ${escapeHtml(entry.category || '')}">
        ${BANK_ORDER.map((id) => `<option value="${id}"${id === bank.id ? ' selected' : ''}>${escapeHtml(BANKS[id].name)}</option>`).join('')}
      </select>
    </label>`;
}

const MOBILE_ENTRIES_PREVIEW = 3;

function renderEntries() {
  const scrollTop = els.entriesList.scrollTop;
  if (!state.entries.length) {
    els.entriesList.innerHTML = '';
  } else {
    els.entriesList.innerHTML = state.entries
      .map(
        (entry) => `
      <div class="entry-row${entry.minPercent ? ' has-range' : ''}" data-id="${entry.id}">
        ${bankSelectMarkup(entry)}
        <input class="cat-input ym-disable-keys" type="text" value="${escapeHtml(entry.category)}" placeholder="Категория" aria-label="Категория кэшбэка" autocomplete="off" spellcheck="false">
        <button type="button" class="limit-btn" ${entry.minPercent ? 'disabled' : ''} aria-pressed="${Boolean(entry.upTo)}" aria-label="До указанного процента">до</button>
        <label class="pct-field" aria-label="Процент кэшбэка">
          <input class="pct-input ym-disable-keys" type="text" inputmode="${isTaxiCategory(entry) ? 'text' : 'decimal'}"
            value="${escapeHtml(formatRate(entry))}" aria-label="${isTaxiCategory(entry) ? 'Процент или диапазон, например 3–7' : 'Процент'}">
          <span>%</span>
        </label>
        <button class="remove-entry" type="button" aria-label="Удалить категорию ${escapeHtml(entry.category || '')}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      </div>
    `,
      )
      .join('');
  }
  els.entriesList.scrollTop = scrollTop;
  const collapsible = state.entries.length > MOBILE_ENTRIES_PREVIEW;
  const collapsed = collapsible && !state.entriesExpanded;
  els.entriesList.classList.toggle('is-collapsed', collapsed);
  els.entriesToggle.hidden = !collapsible;
  els.entriesToggle.setAttribute('aria-expanded', String(collapsible && !collapsed));
  els.entriesToggleLabel.textContent = collapsed
    ? `Показать все (${state.entries.length})`
    : 'Свернуть список';
  updateMeta();
}

function bindEntries() {
  els.entriesList.addEventListener('input', (event) => {
    const row = event.target.closest('.entry-row');
    if (!row) return;
    const entry = state.entries.find((item) => item.id === row.dataset.id);
    if (!entry) return;
    if (event.target.classList.contains('cat-input')) {
      entry.category = event.target.value;
      const taxi = isTaxiCategory(entry);
      row.querySelector('.pct-input').inputMode = taxi ? 'text' : 'decimal';
      if (!taxi && entry.minPercent) {
        entry.minPercent = undefined;
        row.querySelector('.pct-input').value = formatRate(entry);
        row.querySelector('.limit-btn').disabled = false;
        row.classList.remove('has-range');
      }
      saveEntries();
      scheduleRender();
      updateMeta();
    } else if (event.target.classList.contains('pct-input')) {
      const rate = parseRateInput(event.target.value, isTaxiCategory(entry));
      if (!rate) return;
      Object.assign(entry, rate);
      if (entry.minPercent) entry.upTo = false;
      const limit = row.querySelector('.limit-btn');
      limit.disabled = Boolean(entry.minPercent);
      limit.setAttribute('aria-pressed', String(Boolean(entry.upTo)));
      row.classList.toggle('has-range', Boolean(entry.minPercent));
      saveEntries();
      scheduleRender();
    }
  });

  els.entriesList.addEventListener('change', (event) => {
    const row = event.target.closest('.entry-row');
    if (!row) return;
    const entry = state.entries.find((item) => item.id === row.dataset.id);
    if (!entry) return;
    if (event.target.classList.contains('bank-select')) {
      entry.bankId = event.target.value;
      saveEntries();
      renderEntries();
      scheduleRender();
    } else if (event.target.classList.contains('pct-input')) {
      event.target.value = formatRate(entry);
    }
  });

  els.entriesList.addEventListener(
    'blur',
    (event) => {
      if (!event.target.classList.contains('cat-input')) return;
      const row = event.target.closest('.entry-row');
      const entry = state.entries.find((item) => item.id === row?.dataset.id);
      if (!entry) return;
      if (!normalizeSpace(event.target.value)) {
        event.target.value = entry.category;
      }
    },
    true,
  );

  els.entriesList.addEventListener('click', (event) => {
    const limit = event.target.closest('.limit-btn');
    if (limit) {
      const entry = state.entries.find((item) => item.id === limit.closest('.entry-row').dataset.id);
      entry.upTo = !entry.upTo;
      limit.setAttribute('aria-pressed', String(entry.upTo));
      saveEntries();
      scheduleRender();
      return;
    }
    const remove = event.target.closest('.remove-entry');
    if (!remove) return;
    const row = remove.closest('.entry-row');
    state.entries = state.entries.filter((entry) => entry.id !== row.dataset.id);
    saveEntries();
    renderEntries();
    scheduleRender();
    showToast('Категория удалена');
  });

  els.clearEntries.addEventListener('click', () => {
    if (!state.entries.length) return;
    if (!window.confirm('Очистить все категории кэшбэка?')) return;
    state.entries = [];
    clearRecentOffers();
    saveEntries();
    els.ocrSummary.hidden = true;
    renderEntries();
    scheduleRender();
    showToast('Список очищен');
  });

  $('#clearData').addEventListener('click', async () => {
    if (state.ocrBusy || state.downloading || state.loadingBackground) {
      showToast('Дождитесь завершения обработки');
      return;
    }
    if (!window.confirm('Удалить все категории, загруженный фон и настройки этого браузера?')) return;
    try {
      await storedBackground(null);
      localStorage.removeItem(ENTRIES_KEY);
      if (state.customBackground) URL.revokeObjectURL(state.customBackground.url);
      state.customBackground = null;
      state.entries = [];
      clearRecentOffers();
      $('#retryOcr').hidden = true;
      $('#retryOcr').onclick = null;
      state.settings = { ...DEFAULT_SETTINGS };
      state.cachedBlob = null;
      state.blobVersion = -1;
      els.ocrSummary.hidden = true;
      updateSettingsUI();
      renderEntries();
      selectTheme('fir', false);
      localStorage.removeItem(STORAGE_KEY);
      showToast('Данные удалены');
    } catch {
      showToast('Не удалось удалить данные из браузера', true);
    }
  });

  els.entriesToggle.addEventListener('click', () => {
    state.entriesExpanded = !state.entriesExpanded;
    renderEntries();
  });

  els.addEntry.addEventListener('click', () => {
    const usedBanks = new Set(state.entries.map((entry) => entry.bankId));
    const preferred =
      ['tbank', 'sber', 'yandex', 'ozon'].find((id) => !usedBanks.has(id)) ||
      state.entries[0]?.bankId ||
      'other';
    const entry = { id: uid(), bankId: preferred, category: '', percent: 5, updatedAt: Date.now() };
    state.entries.push(entry);
    state.entriesExpanded = true;
    renderEntries();
    const row = els.entriesList.querySelector(`[data-id="${entry.id}"]`);
    const input = row?.querySelector('.cat-input');
    input?.focus();
    row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    scheduleRender();
  });
}

export { bindEntries, renderEntries };
