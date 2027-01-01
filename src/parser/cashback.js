import { normalizeSpace, uid } from '../shared/text.js';
import { bankById } from '../domain/banks.js';
import { dedupeEntries } from '../domain/categories.js?v=2';
import {
  normalizeOcrText,
  cleanLine,
  isStatusOrSystemLine,
  normalizeCategory,
  categoryKey,
  isJunkCategory,
} from '../domain/labels.js?v=2';
import { detectBank } from './bank-detection.js';
import { spatialLinesFromOcr } from './spatial.js';
import { extractPairsFromLine } from './rates.js?v=2';
import { extractGridPairsFromOcr } from './grid.js?v=2';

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

function parseCashbackText(ocrText, data, filename = '') {
  const normalized = normalizeOcrText(ocrText);
  const spatial = spatialLinesFromOcr(data);
  const sourceText = normalizeOcrText(spatial || normalized);
  const bankDetection = detectBank(sourceText, filename);
  const bank = bankById(bankDetection.id);
  const lines = sourceText.split('\n').map(cleanLine).filter(Boolean);
  const partners = bank.id === 'ozon' ? lines.findIndex((line) => /выгода\s+от\s+партн/iu.test(line)) : -1;
  if (partners >= 0) lines.length = partners;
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
  const finalPairs = grid.detected && partners < 0 ? grid.pairs : pairs;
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
    detectionScore: bankDetection.score,
  };
}

export { parseCashbackText };
