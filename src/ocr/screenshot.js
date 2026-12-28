import { normalizeOcrText } from '../domain/labels.js';
import { parseCashbackText } from '../parser/cashback.js';
import { preprocessForOcr } from './preprocess.js';
import { recognizeScreenshot, rescueBankFromTiltedBrand, mergeParsedResults } from './recognize.js';

async function recognizeCategories(worker, image, filename = '') {
  const prepared = preprocessForOcr(image);
  const firstData = await recognizeScreenshot(worker, prepared, '11');
  let parsed = parseCashbackText(firstData.text || '', firstData, filename);
  // Sparse-text mode is best for lists with large gaps, but sometimes drops
  // isolated numbers inside bright pills. If the first pass clearly missed
  // percentages, retry as a uniform block and merge the results.
  const percentMentions = (
    normalizeOcrText(firstData.text || '').match(/\d{1,3}(?:[.,]\d{1,2})?\s*%/gu) || []
  ).length;
  if (
    parsed.entries.length === 0 ||
    (percentMentions >= 3 && parsed.entries.length < percentMentions * 0.65)
  ) {
    try {
      const secondData = await recognizeScreenshot(worker, prepared, '6');
      const secondParsed = parseCashbackText(secondData.text || '', secondData, filename);
      if (secondParsed.entries.length) parsed = mergeParsedResults(parsed, secondParsed);
    } catch (error) {
      console.warn('Повторный проход OCR не удался', error);
    }
  }
  if (parsed.bank.id === 'other') {
    parsed = await rescueBankFromTiltedBrand(worker, prepared, parsed);
  }
  return parsed;
}

export { recognizeCategories };
