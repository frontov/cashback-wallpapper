import { $, els } from '../shared/dom.js';
import { state } from '../state.js';
import { warmRecognition } from '../ocr/workers.js?v=5';
import { handleOcrFiles } from '../ocr/import.js?v=5';

function bindUpload() {
  els.dropzone.addEventListener('pointerdown', warmRecognition);
  els.dropzone.addEventListener('focus', warmRecognition);
  els.dropzone.addEventListener('dragenter', warmRecognition);
  $('#helpStart').addEventListener('pointerdown', warmRecognition);
  els.dropzone.addEventListener('click', () => {
    if (!state.ocrBusy) els.ocrInput.click();
  });

  els.ocrInput.addEventListener('change', () => {
    const files = Array.from(els.ocrInput.files || []);
    els.ocrInput.value = '';
    handleOcrFiles(files);
  });

  ['dragenter', 'dragover'].forEach((eventName) => {
    els.dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      if (!state.ocrBusy) els.dropzone.classList.add('is-dragging');
    });
  });
  ['dragleave', 'dragend'].forEach((eventName) => {
    els.dropzone.addEventListener(eventName, () => els.dropzone.classList.remove('is-dragging'));
  });
  els.dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    els.dropzone.classList.remove('is-dragging');
    if (state.ocrBusy) return;
    if (event.dataTransfer?.files?.length) handleOcrFiles(event.dataTransfer.files);
  });
}

export { bindUpload };
