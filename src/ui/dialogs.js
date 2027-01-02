import { $, els } from '../shared/dom.js';
import { state } from '../state.js';
import { warmRecognition } from '../ocr/workers.js?v=5';

const helpDialog = $('#helpDialog');
const HELP_KEY = 'cashbackWallpaper.helpSeen.v1';

function showHelp() {
  if (helpDialog.open) return;
  helpDialog.showModal();
  warmRecognition();
  document.body.classList.add('modal-open');
  try {
    localStorage.setItem(HELP_KEY, '1');
  } catch {
    // The help button still works with browser storage disabled.
  }
}
function togglePreview() {
  if (els.previewDialog.open) {
    els.previewDialog.close();
    return;
  }
  els.previewDialog.appendChild(els.phoneShell);
  els.phoneShell.setAttribute('aria-label', 'Закрыть полноэкранный предпросмотр');
  document.body.classList.add('modal-open');
  els.previewDialog.showModal();
}

function bindDialogs() {
  els.baker.addEventListener('click', showHelp);
  $('#closeHelp').addEventListener('click', () => helpDialog.close());
  $('#helpStart').addEventListener('click', () => {
    helpDialog.close();
    if (!state.ocrBusy) els.ocrInput.click();
  });
  helpDialog.addEventListener('click', (event) => {
    if (event.target !== helpDialog) return;
    const rect = helpDialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      helpDialog.close();
  });
  helpDialog.addEventListener('close', () => document.body.classList.remove('modal-open'));
  els.phoneShell.addEventListener('click', togglePreview);
  els.phoneShell.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      togglePreview();
    }
  });
  $('#closePreview').addEventListener('click', () => els.previewDialog.close());
  els.previewDialog.addEventListener('click', (event) => {
    if (event.target === els.previewDialog) els.previewDialog.close();
  });
  els.previewDialog.addEventListener('close', () => {
    els.previewStage.appendChild(els.phoneShell);
    els.phoneShell.setAttribute('aria-label', 'Открыть предпросмотр на весь экран');
    document.body.classList.remove('modal-open');
    els.phoneShell.focus({ preventScroll: true });
  });
}

export { bindDialogs, showHelp, HELP_KEY };
