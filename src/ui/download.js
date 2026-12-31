import { $$, els } from '../shared/dom.js';
import { state } from '../state.js';
import { pluralCategories } from '../shared/text.js';
import { updateMeta, showToast } from './feedback.js';
import { ensureBlob, flushRender } from '../canvas/export.js';
import { trackPngCreated } from '../analytics.js';

const FILE_NAME = 'cashback-wallpaper.png';
let resultObjectUrl = null;
let resultBlob = null;
let resultTrigger = null;

function isMobileLike() {
  if (window.matchMedia('(pointer: coarse)').matches) return true;
  if (navigator.maxTouchPoints > 1 && /Macintosh|Mac OS X/i.test(navigator.userAgent)) return true;
  return /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent);
}

function makePngFile(blob) {
  try {
    return new File([blob], FILE_NAME, { type: 'image/png', lastModified: Date.now() });
  } catch {
    return null;
  }
}

function canShareFile(file) {
  if (!file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function')
    return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

function triggerDownload(blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 12000);
}

function openResultModal(blob, shareSupported) {
  if (resultObjectUrl) URL.revokeObjectURL(resultObjectUrl);
  resultBlob = blob;
  resultObjectUrl = URL.createObjectURL(blob);
  resultTrigger = els.downloadBtn;
  els.resultImage.src = resultObjectUrl;
  els.resultImage.alt = 'Готовые обои. Удерживайте картинку, чтобы сохранить её в «Фото».';
  els.resultTitle.textContent = 'Сохраните в «Фото»';
  els.resultText.textContent = shareSupported
    ? 'Нажмите «Поделиться» и выберите «Сохранить изображение». Можно также удерживать картинку.'
    : 'Удерживайте картинку и выберите «Сохранить в Фото». Кнопка ниже скачает PNG в «Файлы».';
  els.saveAgain.hidden = !shareSupported;
  els.saveFile.classList.toggle('btn-primary', !shareSupported);
  els.saveFile.classList.toggle('btn-secondary', shareSupported);
  els.resultModal.hidden = false;
  document.body.classList.add('modal-open');
  window.requestAnimationFrame(() => {
    if (!els.resultModal.hidden) els.modalClose.focus({ preventScroll: true });
  });
}

function closeResultModal() {
  if (els.resultModal.hidden) return;
  els.resultModal.hidden = true;
  document.body.classList.remove('modal-open');
  if (resultObjectUrl) {
    URL.revokeObjectURL(resultObjectUrl);
    resultObjectUrl = null;
  }
  resultBlob = null;
  els.resultImage.removeAttribute('src');
  const target =
    resultTrigger && document.contains(resultTrigger) && !resultTrigger.closest('[hidden]')
      ? resultTrigger
      : els.downloadBtn;
  resultTrigger = null;
  if (target) target.focus({ preventScroll: true });
}

function trapModalFocus(event) {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeResultModal();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = $$(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    els.resultModal,
  ).filter((node) => !node.disabled && node.getClientRects().length > 0);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function resetDownloadState() {
  state.downloading = false;
  updateMeta();
  els.downloadBtn.removeAttribute('aria-busy');
  els.downloadLabel.textContent = 'Скачать обои (PNG)';
}

async function shareResult(file) {
  if (!file || !resultBlob) return;
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    if (error?.name !== 'AbortError') {
      els.resultText.textContent = 'Удерживайте картинку для сохранения в «Фото» или скачайте PNG в «Файлы».';
    }
  }
}

async function handleDownload() {
  if (state.downloading || state.ocrBusy || state.loadingBackground) return;
  state.downloading = true;
  els.downloadBtn.disabled = true;
  els.downloadBtn.setAttribute('aria-busy', 'true');
  els.downloadLabel.textContent = 'Готовим PNG…';
  try {
    flushRender();
    const hidden = state.lastRender.layout.hiddenCount;
    if (
      hidden &&
      !window.confirm(`Не поместились ${hidden} ${pluralCategories(hidden)}. Скачать обои без них?`)
    )
      return;
    let blob = state.cachedBlob && state.blobVersion === state.renderVersion ? state.cachedBlob : null;
    if (!blob) blob = await ensureBlob();
    trackPngCreated();
    const file = makePngFile(blob);
    const mobile = isMobileLike();
    const shareSupported = mobile && canShareFile(file);

    if (mobile) {
      openResultModal(blob, shareSupported);
      // Safari may require a fresh tap when PNG encoding took too long.
      if (shareSupported && navigator.userActivation?.isActive !== false) {
        await shareResult(file);
      }
      return;
    }

    triggerDownload(blob);
    showToast('PNG сохранён · 1290 × 2796');
  } catch (error) {
    console.error('Скачивание', error);
    showToast('Не удалось создать PNG. Попробуйте ещё раз', true);
  } finally {
    resetDownloadState();
  }
}

function bindDownloads() {
  els.downloadBtn.addEventListener('click', handleDownload);
  els.saveAgain.addEventListener('click', () => {
    if (resultBlob) shareResult(makePngFile(resultBlob));
  });
  els.saveFile.addEventListener('click', () => {
    if (resultBlob) triggerDownload(resultBlob);
  });
  els.modalClose.addEventListener('click', closeResultModal);
  els.closeResult.addEventListener('click', closeResultModal);
  els.resultModal.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-modal]')) closeResultModal();
  });
  els.resultModal.addEventListener('keydown', trapModalFocus);
}

export { bindDownloads };
