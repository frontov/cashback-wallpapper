import { makeCanvas } from '../shared/images.js';
import { normalizeOcrText } from '../domain/labels.js?v=2';
import { bankById } from '../domain/banks.js';
import { dedupeEntries } from '../domain/categories.js?v=2';
import { detectBank } from '../parser/bank-detection.js';

async function recognizeScreenshot(worker, prepared, psm) {
  try {
    await worker.setParameters({ tessedit_pageseg_mode: psm });
  } catch (error) {
    console.warn('Не удалось переключить режим OCR', error);
  }
  const { data } = await worker.recognize(
    prepared,
    {},
    { text: true, blocks: true, hocr: false, tsv: false, pdf: false },
  );
  return data;
}

const BANK_RESCUE_ANGLES = [-12, -8, 12, 8];
const BANK_RESCUE_CROP = 0.58;
const BANK_RESCUE_SCALE = 0.75;

function rotatedOcrPreview(source, angleDeg, cropFraction, scale) {
  const w = source.width;
  const h = Math.max(1, Math.round(source.height * cropFraction));
  const rad = (angleDeg * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const canvas = makeCanvas(
    Math.max(1, Math.round((w * cos + h * sin) * scale)),
    Math.max(1, Math.round((w * sin + h * cos) * scale)),
  );
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate(rad);
  g.scale(scale, scale);
  g.drawImage(source, 0, 0, w, h, -w / 2, -h / 2, w, h);
  return canvas;
}

// Bank names are often printed on a tilted card illustration (e.g. «МТС Банк»).
// When the straight pass sees no bank, retry the top of the screenshot at a few
// angles to read the brand, while keeping categories from the original pass.
async function rescueBankFromTiltedBrand(worker, prepared, parsed) {
  if (parsed.bank.id !== 'other') return parsed;
  let combined = '';
  for (const angle of BANK_RESCUE_ANGLES) {
    try {
      const crop = rotatedOcrPreview(prepared, angle, BANK_RESCUE_CROP, BANK_RESCUE_SCALE);
      const data = await recognizeScreenshot(worker, crop, '11');
      const text = normalizeOcrText(data.text || '');
      if (!text) continue;
      combined += `\n${text}`;
      const detection = detectBank(combined, '');
      if (detection.id === 'other') continue;
      const bank = bankById(detection.id);
      return {
        ...parsed,
        bank,
        detectionScore: Math.max(parsed.detectionScore || 0, detection.score),
        entries: parsed.entries.map((entry) => ({ ...entry, bankId: bank.id })),
        bankRescued: true,
      };
    } catch (error) {
      console.warn('Резервное определение банка не удалось', error);
    }
  }
  return parsed;
}

function mergeParsedResults(primary, secondary) {
  return {
    ...primary,
    entries: dedupeEntries([...primary.entries, ...secondary.entries]),
    text: `${primary.text}\n${secondary.text}`,
    lines: primary.lines.concat(secondary.lines || []),
    passes: (primary.passes || 1) + 1,
  };
}

export { recognizeScreenshot, rescueBankFromTiltedBrand, mergeParsedResults };
