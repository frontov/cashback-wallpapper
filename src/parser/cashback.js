import { normalizeSpace, uid } from '../shared/text.js';
import { bankById } from '../domain/banks.js';
import { dedupeEntries } from '../domain/categories.js?v=4';
import {
  normalizeOcrText,
  cleanLine,
  isStatusOrSystemLine,
  normalizeCategory,
  categoryKey,
  isJunkCategory,
} from '../domain/labels.js?v=4';
import { detectBank } from './bank-detection.js';
import { clusterOcrLines } from './spatial.js';
import { extractPairsFromLine, parsePercentCell } from './rates.js?v=4';
import { extractGridPairsFromOcr } from './grid.js?v=4';

function sectionLabel(section, category) {
  return section && categoryKey(category) !== categoryKey(section) ? `${section} · ${category}` : category;
}

function taxiSectionHeading(line) {
  const text = normalizeSpace(line).toLowerCase().replace(/ё/g, 'е');
  if (
    /^(?:повышенный\s+|ваш\s+|любимый\s+)?(?:кэшбэк|кешбэк|кешбек|кэшбек)\s+(?:в|во|на|за)\s+(?:(?:яндекс|yandex)\s+)?такси(?=$|[\s.:!—–-])/u.test(
      text,
    )
  ) {
    return 'Такси';
  }
  return null;
}

function genericHeadingLike(line) {
  const text = normalizeSpace(line).toLowerCase().replace(/ё/g, 'е');
  const end = '(?=$|[\\s.,:;!?—–-])';
  const cashbackHeading = new RegExp(
    `^(?:повышенный\\s+|ваш[и]?\\s+|любим[ыо][йе]\\s+|максимальный\\s+|стандартный\\s+|базовый\\s+)?(?:кэшбэк|кешбэк|кешбек|кэшбек)${end}`,
    'u',
  );
  const categoriesHeading = new RegExp(`^(?:ваши\\s+|мои\\s+|все\\s+)?категории${end}`, 'u');
  const offersHeading = new RegExp(`^(?:выгодные|специальные|персональные)\\s+предложения${end}`, 'u');
  if (cashbackHeading.test(text)) return true;
  if (categoriesHeading.test(text)) return true;
  if (offersHeading.test(text)) return true;
  if (/^выгода\s+от\s+партн/u.test(text)) return true;
  return false;
}

// MTS places each rate between the title and its smaller subtitle.
function titledRows(rows) {
  const heading = rows.findIndex(row => /повышенный\s+к[еэ]шб[еэ]к/iu.test(row.text));
  if (heading < 0) return [];
  const pairs = [];
  for (const row of rows.slice(heading + 1)) {
    const rate = row.words.at(-1);
    const value = parsePercentCell(rate.text);
    if (!value || rate.x0 < row.x1 * 0.8) continue;
    const title = rows.findLast(line => line.cy < rate.cy && rate.cy - line.cy < rate.h * 1.6
      && line.words.some(word => word.x0 < rate.x0 && /\p{L}{3}/u.test(word.text)));
    if (!title) continue;
    const category = normalizeCategory(title.words.filter(word => word.x1 < rate.x0)
      .map(word => word.text).join(' '));
    if (!isJunkCategory(category)) pairs.push({ ...value, category });
  }
  return pairs;
}

// On Yandex Pay the labels share a left edge; the icon is separated by a gap.
function yandexLabel(row) {
  const words = row.words;
  if (!/%/u.test(row.text)) return row.text;
  const first = words.findIndex((word, i) => i > 0 && word.x0 - words[i - 1].x1 > row.avgH
    && /\p{L}{3}/u.test(word.text) && words.slice(0, i).every(w => !/\p{L}{3}|%/u.test(w.text)));
  return first > 0 ? words.slice(first).map(word => word.text).join(' ') : row.text;
}

function parseCashbackText(ocrText, data, filename = '') {
  const normalized = normalizeOcrText(ocrText);
  const rows = clusterOcrLines(data);
  const spatial = rows.map(row => row.text).join('\n');
  const sourceText = normalizeOcrText(spatial || normalized);
  const bankDetection = detectBank(sourceText, filename);
  const cards = ['other', 'mts'].includes(bankDetection.id) ? titledRows(rows) : [];
  if (bankDetection.id === 'other' && cards.length >= 2 && /не\s+включая\s+фастфуд|магазины\s+товаров\s+для\s+спорта/iu.test(sourceText)) {
    bankDetection.id = 'mts';
  }
  const bank = bankById(bankDetection.id);
  const text = bank.id === 'yandex' && rows.length ? normalizeOcrText(rows.map(yandexLabel).join('\n')) : sourceText;
  const lines = text.split('\n').map(cleanLine).filter(Boolean);
  const partners = bank.id === 'ozon' ? lines.findIndex((line) => /выгода\s+от\s+партн/iu.test(line)) : -1;
  if (partners >= 0) lines.length = partners;
  if (bank.id === 'ozon') {
    const promo = lines.findIndex((line, i) => /%/u.test(line) && /^до\s+\d+\s+[а-яё]+/iu.test(lines[i + 1] || ''));
    if (promo >= 0) lines.length = promo;
  }
  const pairs = [];
  let pendingCats = [];
  let pendingIdx = [];
  let pendingPercent = null;
  let skipLineIdx = -1;
  let sectionCategory = null;

  const resetPendingCats = () => {
    pendingCats = [];
    pendingIdx = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === skipLineIdx) {
      skipLineIdx = -1;
      continue;
    }
    if (isStatusOrSystemLine(line, i, lines.length)) {
      if (i < 5) resetPendingCats();
      continue;
    }
    const extraction = extractPairsFromLine(line, i, lines.length);
    if (extraction.pairs.length) {
      let chosenPairs = extraction.pairs.filter((pair) => !isJunkCategory(pair.category));
      if (sectionCategory) {
        chosenPairs = chosenPairs.map((pair) => ({
          ...pair,
          category: sectionLabel(sectionCategory, pair.category),
        }));
      }
      // Rows like «МТС Банк» show a bold title, then a grey description wrapped
      // onto a second line with the percent on the right:
      //   АЗС, парковки, платные дороги
      //   Автозаправочные станции, платные        5%
      //   парковки и гаражи
      // The standalone title directly above is the real category label.
      if (!sectionCategory && chosenPairs.length === 1 && pendingCats.length) {
        const lastIdx = pendingIdx[pendingIdx.length - 1];
        const title = pendingCats[pendingCats.length - 1];
        const nextLine = lines[i + 1] || '';
        const nextExtraction = nextLine ? extractPairsFromLine(nextLine, i + 1, lines.length) : null;
        const nextIsContinuation =
          Boolean(nextLine) &&
          /^[a-zа-яё]/u.test(nextLine) &&
          !/%/u.test(nextLine) &&
          Boolean(nextExtraction) &&
          !nextExtraction.pairs.length &&
          nextExtraction.orphanPercent === null &&
          !isJunkCategory(normalizeCategory(nextLine));
        if (lastIdx === i - 1 && nextIsContinuation && title.split(/\s+/).length >= 2) {
          chosenPairs = [{ ...chosenPairs[0], category: title }];
          skipLineIdx = i + 1;
        }
      }
      for (const pair of chosenPairs) {
        pairs.push(pair);
      }
      resetPendingCats();
      pendingPercent = null;
      continue;
    }

    if (extraction.orphanPercent !== null) {
      if (pendingCats.length) {
        let category = pendingCats[pendingCats.length - 1];
        if (pendingCats.length > 1) {
          const previous = pendingCats[pendingCats.length - 2];
          if (/^(и|или|в|во|на|с|со|для|по)\s/iu.test(category) || category.split(' ').length < 3) {
            category = `${previous} ${category}`.trim();
          }
        }
        if (!isJunkCategory(category)) {
          pairs.push({
            category: sectionLabel(sectionCategory, normalizeCategory(category)),
            percent: extraction.orphanPercent,
            minPercent: extraction.minPercent,
            upTo: extraction.upTo,
          });
        }
        resetPendingCats();
        pendingPercent = null;
      } else if (pendingPercent === null) {
        pendingPercent = {
          percent: extraction.orphanPercent,
          minPercent: extraction.minPercent,
          upTo: extraction.upTo,
        };
      }
      continue;
    }

    const headingSection = taxiSectionHeading(line);
    if (headingSection) {
      sectionCategory = headingSection;
      resetPendingCats();
      pendingPercent = null;
      continue;
    }
    if (genericHeadingLike(line)) sectionCategory = null;
    const standalone = normalizeCategory(line);
    if (isJunkCategory(standalone)) continue;
    if (pendingPercent !== null) {
      pairs.push({ category: sectionLabel(sectionCategory, standalone), ...pendingPercent });
      pendingPercent = null;
      resetPendingCats();
    } else {
      pendingCats.push(standalone);
      pendingIdx.push(i);
      if (pendingCats.length > 3) {
        pendingCats.shift();
        pendingIdx.shift();
      }
    }
  }

  const grid = extractGridPairsFromOcr(data, bank.id);
  let finalPairs = pairs;
  if (bank.id === 'mts' && cards.length >= 2) finalPairs = cards;
  else if (grid.detected && partners < 0) finalPairs = grid.pairs;
  const entries = dedupeEntries(
    finalPairs.map((pair) => ({
      id: uid(),
      bankId: bank.id,
      category: normalizeCategory(pair.category),
      percent: pair.percent,
      minPercent: pair.minPercent,
      upTo: Boolean(pair.upTo),
    })),
  );

  return {
    bank,
    entries,
    text: normalized,
    lines,
    unmatchedRate: !grid.detected && !cards.length ? pendingPercent : null,
    detectionScore: bankDetection.score,
  };
}

export { parseCashbackText };
