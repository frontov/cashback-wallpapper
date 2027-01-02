import { els } from '../shared/dom.js';
import { loadImageFile } from '../shared/images.js';
import { pluralBanks, pluralCategories } from '../shared/text.js';
import { state } from '../state.js';
import { saveEntries } from '../storage.js?v=5';
import { bankById } from '../domain/banks.js';
import { dedupeEntries, isCashbackCategory } from '../domain/categories.js?v=5';
import { normalizeOcrText } from '../domain/labels.js?v=5';
import { parseCashbackText } from '../parser/cashback.js?v=5';
import { scheduleRender } from '../canvas/export.js';
import { renderEntries } from '../ui/entries.js?v=5';
import { showToast } from '../ui/feedback.js';
import { resetProgress, setOcrUiBusy, reportFileProgress, updateOcrProgress } from './progress.js';
import { fileKey, recentOffers, replaceRecentOffers } from './cache.js';
import { runQueue } from './workers.js?v=5';
import { preprocessForOcr } from './preprocess.js';
import { recoverMissingRow, recognizeScreenshot, rescueBankFromTiltedBrand, mergeParsedResults } from './recognize.js?v=6';
import { expectedCategories, reviewRows, reviewReasons } from './review.js?v=6';
import { reviewImport } from '../ui/review.js?v=6';

async function handleOcrFiles(fileList) {
  if (state.ocrBusy) return;
  const retry = document.querySelector('#retryOcr');
  retry.hidden = true;
  retry.onclick = null;
  let files = Array.from(fileList || []).filter((file) => file && file.type.startsWith('image/'));
  if (!files.length) {
    showToast('Выберите скриншоты в формате PNG, JPG или WebP', true);
    return;
  }
  if (files.length > 12) {
    files = files.slice(0, 12);
    showToast('Можно обработать не более 12 скриншотов за один раз');
  }
  setOcrUiBusy(true);
  resetProgress(files);
  updateOcrProgress(1, 'Подготавливаем скриншоты', 'Первый запуск может занять немного больше времени.');
  const reports = [];
  const reviews = [];
  const results = [];
  const batchOffers = new Map();
  const keys = [];
  const pending = [];
  let nextFile = 0;
  const processQueue = async (slot) => {
    const worker = slot.worker;
    while (nextFile < pending.length) {
      const i = pending[nextFile++];
      const file = files[i];
      slot.index = i;
      reportFileProgress(i, 0.01);
      let objectUrl = null;
      try {
        const loaded = await loadImageFile(file);
        objectUrl = loaded.url;
        const prepared = preprocessForOcr(loaded.image);
        const firstData = await recognizeScreenshot(worker, prepared, '11');
        let parsed = parseCashbackText(firstData.text || '', firstData, file.name);
        // Sparse-text mode is best for lists with large gaps, but sometimes drops
        // isolated numbers inside bright pills. If the first pass clearly missed
        // percentages, retry as a uniform block and merge the results.
        const percentMentions = (
          normalizeOcrText(firstData.text || '').match(/\d{1,3}(?:[.,]\d{1,2})?\s*%/gu) || []
        ).length;
        const expected = expectedCategories(parsed);
        if (expected && parsed.entries.length === expected - 1 && expected >= 4) {
          try {
            parsed = await recoverMissingRow(worker, prepared, firstData, parsed);
          } catch (error) {
            console.warn('Не удалось перечитать строку', error);
          }
        } else if (
          parsed.entries.length === 0 ||
          (percentMentions >= 3 && parsed.entries.length < percentMentions * 0.65)
        ) {
          try {
            const secondData = await recognizeScreenshot(worker, prepared, '6');
            const secondParsed = parseCashbackText(secondData.text || '', secondData, file.name);
            if (secondParsed.entries.length) parsed = mergeParsedResults(parsed, secondParsed);
          } catch (error) {
            console.warn('Повторный проход OCR не удался', error);
          }
        }
        if (parsed.bank.id === 'other') {
          parsed = await rescueBankFromTiltedBrand(worker, prepared, parsed);
        }
        const accepted = parsed.entries.filter(isCashbackCategory);
        results[i] = accepted;
        const rows = reviewRows(parsed, accepted);
        const reasons = reviewReasons(parsed, rows);
        if (rows.length && reasons.length) {
          reviews[i] = { rows, reasons, bankId: parsed.bank.id };
        } else if (keys[i] && accepted.length) {
          batchOffers.set(keys[i], {
            entries: accepted,
            bank: parsed.bank.name,
            file: window.crypto?.subtle ? undefined : file,
          });
        }
        reports[i] = `${i + 1}. ${parsed.bank.name} · ${accepted.length || 'Нет категорий'}`;
      } catch (error) {
        reports[i] = `${i + 1}. Не удалось обработать`;
        console.warn('Ошибка распознавания', error);
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        slot.index = null;
        reportFileProgress(i, 1);
      }
    }
  };

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const key = await fileKey(file);
      keys[i] = key;
      const cached = key && recentOffers.get(key);
      if (!cached) {
        pending.push(i);
        continue;
      }
      results[i] = cached.entries;
      reports[i] = `${i + 1}. ${cached.bank} · ${cached.entries.length}`;
      batchOffers.set(key, cached);
      reportFileProgress(i, 1);
    }

    if (pending.length) {
      await runQueue(pending.length, processQueue, () => nextFile < pending.length);
    }
    replaceRecentOffers(batchOffers);
    for (let i = 0; i < reviews.length; i++) {
      if (!reviews[i]) continue;
      const checked = await reviewImport(files[i], reviews[i], i);
      if (!checked) {
        els.ocrSummary.hidden = false;
        els.ocrSummary.textContent = 'Импорт отменён. Список сохранён.';
        return;
      }
      results[i] = checked;
      reports[i] = checked.length ? `${i + 1}. ${bankById(checked[0].bankId).name} · ${checked.length}` : `${i + 1}. Пропущен`;
    }
    const allParsed = results.flat();
    if (!allParsed.length) {
      updateOcrProgress(100, 'Текст распознан', 'Категории не найдены — попробуйте другой скриншот.');
      els.ocrSummary.hidden = false;
      els.ocrSummary.classList.add('is-error');
      els.ocrSummary.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5M12 16.2v.1"/></svg><span>Не удалось найти пары «категория — процент». Попробуйте более чёткий скриншот списка кэшбэка.</span>`;
      return;
    }

    const incoming = dedupeEntries(allParsed);
    const banksToUpdate = new Set(incoming.map((entry) => entry.bankId));
    const affected = [...banksToUpdate].filter((id) => state.entries.some((entry) => entry.bankId === id));
    if (affected.length) {
      const names = affected.map((id) => bankById(id).name).join(', ');
      const confirmed = window.confirm(
        `Заменить категории для ${names}? Старые ставки и ручные правки этих банков будут удалены. Если скриншоты неполные, нажмите «Отмена».`,
      );
      if (!confirmed) {
        els.ocrSummary.hidden = false;
        els.ocrSummary.textContent = 'Импорт отменён. Список сохранён.';
        return;
      }
    }
    const updatedAt = Date.now();
    state.entries = [
      ...state.entries.filter((entry) => !banksToUpdate.has(entry.bankId)),
      ...incoming.map((entry) => ({ ...entry, updatedAt })),
    ];
    saveEntries();
    state.entriesExpanded = false;
    renderEntries();
    scheduleRender();
    updateOcrProgress(100, 'Готово', '');
    els.ocrSummary.hidden = false;
    els.ocrSummary.classList.remove('is-error');
    const banks = new Set(state.entries.map((entry) => entry.bankId)).size;
    const count = state.entries.length;
    els.ocrSummary.textContent = [
      `${count} ${pluralCategories(count)} · ${banks} ${pluralBanks(banks)}. Проверьте список.`,
      ...reports,
    ].join('\n');
  } catch (error) {
    console.error(error);
    updateOcrProgress(100, 'Ошибка распознавания', '');
    els.ocrSummary.hidden = false;
    els.ocrSummary.classList.add('is-error');
    els.ocrSummary.textContent = 'Не удалось запустить распознавание. Проверьте соединение и повторите попытку.';
    retry.hidden = false;
    retry.onclick = () => handleOcrFiles(files);
  } finally {
    setOcrUiBusy(false);
  }
}

export { handleOcrFiles };
