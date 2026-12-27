import { $, els } from '../shared/dom.js';
import { pluralCategories } from '../shared/text.js';
import { state } from '../state.js';

let toastTimer = 0;
function showToast(message, isError = false) {
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', Boolean(isError));
  els.toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove('is-visible'), 3600);
}

function updateMeta() {
  els.entryCount.textContent = String(state.entries.length);
  const dates = state.entries.filter((entry) => entry.category.trim()).map((entry) => entry.updatedAt || 0);
  const oldest = dates.length ? Math.min(...dates) : 0;
  const date = oldest ? new Date(oldest) : null;
  const now = new Date();
  const stale = date && (date.getMonth() !== now.getMonth() || date.getFullYear() !== now.getFullYear());
  const status = $('#entriesDate');
  status.hidden = !dates.length;
  status.textContent = !date
    ? 'Дата обновления неизвестна. Проверьте ставки.'
    : `Самая ранняя запись · ${date.toLocaleDateString('ru-RU')}${stale ? ' · Проверьте ставки' : ''}`;
  status.classList.toggle('warning', !date || Boolean(stale));
  const hidden = state.lastRender?.layout.hiddenCount || 0;
  const notice = $('#exportNotice');
  notice.hidden = !hidden;
  notice.textContent = hidden ? `На обои не поместятся ${hidden} ${pluralCategories(hidden)}` : '';
  els.clearEntries.hidden = !state.entries.length;
  els.downloadBtn.disabled =
    state.downloading ||
    state.ocrBusy ||
    state.loadingBackground ||
    !state.entries.some((entry) => entry.category.trim());
}

export { showToast, updateMeta };
