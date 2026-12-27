import { els } from '../shared/dom.js';
import { clamp } from '../shared/text.js';
import { state } from '../state.js';
import { updateMeta } from '../ui/feedback.js';

let ocrProgress = [];
let ocrInitProgress = 0;
function setOcrUiBusy(busy) {
  state.ocrBusy = busy;
  updateMeta();
  els.dropzone.setAttribute('aria-busy', String(busy));
  els.dropzone.disabled = busy;
  els.ocrProgress.hidden = !busy;
  if (busy) {
    els.ocrSummary.hidden = true;
    els.ocrSummary.classList.remove('is-error');
    els.ocrSummary.innerHTML = '';
  }
}

function updateOcrProgress(percent, stage, note) {
  const p = clamp(Math.round(percent), 0, 100);
  els.ocrPercent.textContent = `${p}%`;
  els.ocrBar.style.width = `${p}%`;
  if (stage) els.ocrStage.textContent = stage;
  if (note !== undefined) els.ocrNote.textContent = note;
}

function ocrStageLabel(status) {
  if (status === 'loading tesseract core') return 'Подготовка';
  if (status === 'initializing tesseract') return 'Подготовка';
  if (status === 'loading language traineddata' || status === 'loading language traineddata (from cache)')
    return 'Загружаем русский и английский';
  if (status === 'initializing api') return 'Подготавливаем распознавание';
  if (status === 'recognizing text') return 'Распознаём текст';
  return 'Подготовка';
}

function reportFileProgress(index, progress) {
  ocrProgress[index] = Math.max(ocrProgress[index], progress);
  const done = ocrProgress.filter((value) => value === 1).length;
  const total = ocrProgress.reduce((sum, value) => sum + value, 0);
  updateOcrProgress(
    22 + (75 * total) / ocrProgress.length,
    `Обработано ${done} из ${ocrProgress.length}`,
    'Распознаём скриншоты на устройстве.',
  );
}

function handleOcrLog(slot, message) {
  if (!state.ocrBusy) return;
  const status = message.status || '';
  const progress = Number(message.progress) || 0;
  if (status === 'recognizing text' && slot.index !== null) {
    reportFileProgress(slot.index, Math.min(0.94, progress * 0.94));
    return;
  }
  if (ocrProgress.some((value) => value > 0)) return;
  if (status === 'loading tesseract core') {
    ocrInitProgress = Math.max(ocrInitProgress, progress * 8);
  } else if (status === 'initializing tesseract') {
    ocrInitProgress = Math.max(ocrInitProgress, 8 + progress * 4);
  } else if (status.startsWith('loading language traineddata')) {
    ocrInitProgress = Math.max(ocrInitProgress, 12 + progress * 8);
  } else if (status === 'initializing api') {
    ocrInitProgress = Math.max(ocrInitProgress, 21 + progress * 2);
  }
  updateOcrProgress(ocrInitProgress, ocrStageLabel(status), 'Первый запуск может занять несколько минут.');
}

function resetProgress(files) {
  ocrProgress = files.map(() => 0);
  ocrInitProgress = 0;
}

export { resetProgress, reportFileProgress, handleOcrLog, setOcrUiBusy, updateOcrProgress };
