import { clusterOcrLines } from '../parser/spatial.js';
import { extractPairsFromLine } from '../parser/rates.js?v=5';
import { uid } from '../shared/text.js';

import { makeCanvas } from '../shared/images.js';
import { categoryKey, normalizeOcrText } from '../domain/labels.js?v=5';
import { bankById } from '../domain/banks.js';
import { dedupeEntries } from '../domain/categories.js?v=5';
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

// Infer one internal gap only when the surrounding rows match the parsed list.
export function missingRow(rows, entries) {
  const anchors = [];
  for (const row of rows) {
    const entry = entries[anchors.length];
    const start = row.words.findIndex(word => /\d+%/u.test(word.text));
    if (start < 0) continue;
    const label = row.words.slice(start).map(word => word.text).join(' ');
    if (categoryKey(label) !== categoryKey(entry.percent + '% ' + entry.category)) continue;
    anchors.push(row.words[start]);
    if (anchors.length === entries.length) break;
  }
  if (anchors.length !== entries.length || anchors.length < 3) return null;
  const gaps = anchors.slice(1).map((a, i) => a.cy - anchors[i].cy);
  const step = Math.min(...gaps);
  const large = gaps.filter(gap => gap > step * 1.7 && gap < step * 2.3);
  if (step <= 0 || large.length !== 1 || gaps.some(g => g !== large[0] && g > step * 1.2)) return null;
  const index = gaps.indexOf(large[0]) + 1;
  return { index, cy: anchors[index].cy - large[0] / 2, step, x: anchors[index].x0 };
}

export async function recoverMissingRow(worker, source, data, parsed) {
  const gap = missingRow(clusterOcrLines(data), parsed.entries);
  if (!gap) return parsed;
  const x = Math.max(0, Math.round(gap.x - gap.step * 0.13));
  const crop = makeCanvas(source.width * 0.89 - x, gap.step * 0.75);
  const y = Math.round(gap.cy - crop.height / 2);
  crop.getContext('2d').drawImage(source, -x, -y);
  const result = await recognizeScreenshot(worker, crop, '7');
  const line = normalizeOcrText(result.text || '').trim();
  if (!/^\d{1,3}(?:[.,]\d+)?\s*%\s*\p{L}{3}/u.test(line) || line.split('%').length !== 2) return parsed;
  const [pair] = extractPairsFromLine(line, 0, 1).pairs;
  if (!pair || parsed.entries.some(e => categoryKey(e.category) === categoryKey(pair.category))) return parsed;
  const entries = parsed.entries.slice();
  entries.splice(gap.index, 0, { ...pair, id: uid(), bankId: parsed.bank.id });
  return { ...parsed, entries, unmatchedRate: null };
}
