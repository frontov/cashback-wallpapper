import { handleOcrLog } from './progress.js';

const TESSERACT_CDN = [
  'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js',
];
let tesseractLoader = null;
const ocrWorkers = [];
let firstWorkerReady = null;
let secondWorkerReady = null;
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = Array.from(document.scripts).find((script) => script.src === src);
    if (existing?.dataset.loaded === 'true') {
      resolve();
      return;
    }
    if (existing) existing.remove();
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';
    script.async = true;
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error(`Не удалось загрузить ${src}`));
    };
    const timer = setTimeout(fail, 20000);
    script.addEventListener(
      'load',
      () => {
        clearTimeout(timer);
        script.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );
    script.addEventListener('error', fail, { once: true });
    document.head.appendChild(script);
  });
}

async function ensureTesseract() {
  if (window.Tesseract) return window.Tesseract;
  if (tesseractLoader) return tesseractLoader;
  tesseractLoader = (async () => {
    let lastError = null;
    for (const src of TESSERACT_CDN) {
      try {
        await loadScript(src);
        if (window.Tesseract) return window.Tesseract;
        const broken = Array.from(document.scripts).find((script) => script.src === src);
        if (broken) broken.remove();
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error('Распознавание недоступно');
  })();
  try {
    return await tesseractLoader;
  } catch (error) {
    tesseractLoader = null;
    throw error;
  }
}
async function startWorker(Tesseract, options) {
  let timer;
  let expired = false;
  const failure = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Превышено время ожидания')), 60000);
    options.errorHandler = reject;
  });
  const starting = Promise.resolve()
    .then(() => Tesseract.createWorker('rus+eng', 1, options))
    .then((worker) => {
      if (expired) worker.terminate();
      return worker;
    });
  try {
    return await Promise.race([starting, failure]);
  } finally {
    clearTimeout(timer);
    expired = true;
  }
}

function prepareRecognition() {
  firstWorkerReady ??= getOcrWorker(0).catch((error) => {
    firstWorkerReady = null;
    throw error;
  });
  return firstWorkerReady;
}

async function getOcrWorker(index) {
  if (ocrWorkers[index]) return ocrWorkers[index];
  const Tesseract = await ensureTesseract();
  const slot = { index: null, worker: null };
  const options = { logger: (message) => handleOcrLog(slot, message) };
  let worker;
  try {
    worker = await startWorker(Tesseract, { ...options });
  } catch (error) {
    console.warn('Повторная инициализация OCR через резервный CDN', error);
    worker = await startWorker(Tesseract, {
      ...options,
      workerPath: 'https://unpkg.com/tesseract.js@5.1.1/dist/worker.min.js',
      corePath: 'https://unpkg.com/tesseract.js-core@5.1.1',
      langPath: 'https://tessdata.projectnaptha.com/4.0.0',
    });
  }
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: '11',
      preserve_interword_spaces: '1',
      user_defined_dpi: '300',
    });
  } catch (error) {
    console.warn('Не удалось применить параметры OCR', error);
  }
  slot.worker = worker;
  ocrWorkers[index] = slot;
  return slot;
}
function warmRecognition() {
  if (navigator.connection?.saveData || ocrWorkers[0]) return;
  prepareRecognition().catch(() => {
    // The next import retries a failed background download.
  });
}

async function runQueue(count, processQueue, hasPending) {
  const first = await prepareRecognition();
  const tasks = [processQueue(first)];
  if (
    count > 1 &&
    navigator.hardwareConcurrency !== 1 &&
    (!navigator.deviceMemory || navigator.deviceMemory >= 4)
  ) {
    // The first worker can finish while the second one is still loading.
    secondWorkerReady ??= getOcrWorker(1).catch((error) => {
      console.warn('Продолжаем обработку в одном потоке', error);
      secondWorkerReady = null;
      return null;
    });
    let secondaryTask;
    const dispatch = secondWorkerReady.then((slot) => {
      if (slot && hasPending()) secondaryTask = processQueue(slot);
    });
    await Promise.race([tasks[0], dispatch]);
    if (secondaryTask) tasks.push(secondaryTask);
  }
  await Promise.all(tasks);
}

export { warmRecognition, runQueue };
