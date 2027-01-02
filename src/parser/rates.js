import { normalizeSpace } from '../shared/text.js';
import { parseRateInput } from '../domain/rates.js';
import {
  normalizeOcrText,
  normalizeCategory,
  normalizeSuffixCategory,
  isJunkCategory,
} from '../domain/labels.js?v=3';

const RATE_PATTERN = /(?:(\d{1,3}(?:[.,]\d{1,2})?)\s*[-–—]\s*)?(\d{1,3}(?:[.,]\d{1,2})?)\s*%/gu;

function extractPairsFromLine(line, index, totalLines) {
  const matches = Array.from(line.matchAll(RATE_PATTERN));
  if (!matches.length) return { pairs: [], orphanPercent: null, isOnlyPercent: false };
  const validMatches = [];
  for (const match of matches) {
    const rate = parseRateInput(match[0].replace('%', ''), true);
    if (rate) validMatches.push({ match, value: rate.percent, minPercent: rate.minPercent });
  }
  if (!validMatches.length) return { pairs: [], orphanPercent: null, isOnlyPercent: false };

  const pairs = [];
  let cursor = 0;
  for (let i = 0; i < validMatches.length; i += 1) {
    const item = validMatches[i];
    const before = line.slice(cursor, item.match.index);
    cursor = item.match.index + item.match[0].length;
    const upTo = /(?:^|[^\p{L}])до\s*$/iu.test(before);
    const candidate = normalizeCategory(before);
    if (!isJunkCategory(candidate)) {
      pairs.push({ category: candidate, percent: item.value, minPercent: item.minPercent, upTo });
      continue;
    }
    if (validMatches.length === 1) {
      const afterRaw = line.slice(cursor);
      const after = normalizeSuffixCategory(afterRaw);
      if (!after || isJunkCategory(after)) continue;
      const beforeCompact = before.toLowerCase().replace(/[^\p{L}]/gu, '');
      const beforeWords =
        before
          .toLowerCase()
          .replace(/[^\p{L}\s]/gu, ' ')
          .match(/[\p{L}]+/gu) || [];
      const suffixHasPreposition = /^(на|в|во|за|для|по)\s+/iu.test(normalizeSpace(afterRaw));
      const FILLER_PREFIX_RE =
        /^(до|от|около|всего|максимум|макс|ставка|кэшбэк|кешбэк|кэш|выгода|доход|итого|бонус|бонусы)$/iu;
      const allFiller = beforeWords.every((word) => FILLER_PREFIX_RE.test(word));
      // Prefix made only of OCR noise (icon fragments, stray letters like «О», «a», «D»).
      const beforeIsNoise =
        !beforeWords.length || allFiller || (beforeCompact.length <= 2 && beforeWords.length <= 1);
      const onlyGenericFiller = beforeWords.every((word) =>
        /^(до|от|около|всего|максимум|макс|ставка|выгода|доход|итого)$/iu.test(word),
      );
      if (suffixHasPreposition && beforeIsNoise) {
        pairs.push({ category: after, percent: item.value, minPercent: item.minPercent, upTo });
      } else if (beforeIsNoise && (beforeCompact.length <= 2 || onlyGenericFiller || !beforeWords.length)) {
        pairs.push({ category: after, percent: item.value, minPercent: item.minPercent, upTo });
      }
    }
  }

  const remaining = line.replace(RATE_PATTERN, '').trim();
  const isOnlyPercent =
    !remaining.replace(/^до$/iu, '').replace(/[^\p{L}\p{N}%]/gu, '') && validMatches.length === 1;
  let orphanPercent = null;
  if (!pairs.length && isOnlyPercent) {
    const value = validMatches[0].value;
    const nearEdge = index < 4 || index >= totalLines - 2;
    if (!(value === 100 && nearEdge)) orphanPercent = value;
  }
  return {
    pairs,
    orphanPercent,
    isOnlyPercent,
    minPercent: validMatches[0].minPercent,
    upTo: /^до$/iu.test(remaining),
  };
}

const PERCENT_CELL_PREFIX_RE = /^(до|от|около|всего|максимум|макс|ставка|кэшбэк|кешбэк)$/iu;

function parsePercentCell(text) {
  const cleaned = normalizeOcrText(text).trim();
  if (!cleaned) return null;
  const matches = Array.from(cleaned.matchAll(RATE_PATTERN));
  if (matches.length !== 1) return null;
  const rate = parseRateInput(matches[0][0].replace('%', ''), true);
  if (!rate) return null;
  const restParts = cleaned
    .replace(RATE_PATTERN, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/[^\p{L}]/gu, ''))
    .filter(Boolean);
  if (restParts.some((token) => !PERCENT_CELL_PREFIX_RE.test(token))) return null;
  return rate;
}

export { extractPairsFromLine, parsePercentCell };
