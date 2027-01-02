import { normalizeSpace } from '../shared/text.js';
import { categoryKey, cleanCategoryPrefix, isEquationFragment } from './labels.js?v=5';

function isCashbackCategory(entry) {
  if (isEquationFragment(entry.category)) return false;
  if (entry.bankId === 'ozon' && /^kelwut$/iu.test(normalizeSpace(entry.category))) return false;
  if (entry.bankId !== 'mts') return true;
  const label = categoryKey(entry.category);
  return (
    !/(?:^| )уровн(?:е|я|и|ей|ем|ю|ь)(?: |$)/u.test(label) &&
    !/^(?:private|приват|топ|top|плюс|plus)$/u.test(label)
  );
}

function isTaxiCategory(entry) {
  const label = categoryKey(entry.category);
  return (
    /^(?:(?:яндекс|yandex) )?такси(?: |$)/u.test(label) ||
    label === 'поездки на такси' ||
    (entry.bankId === 'yandex' && /^(?:комфорт(?: plus)?|ультима|ultima)$/u.test(label))
  );
}

function dedupeEntries(entries, restoring = false) {
  const map = new Map();
  const corrected = new Set();
  if (restoring) {
    for (const entry of entries) {
      const label = cleanCategoryPrefix(entry.category);
      if (label !== entry.category) corrected.add(`${entry.bankId}::${label.toLowerCase()}`);
    }
  }
  for (const entry of entries) {
    const taxi = isTaxiCategory(entry);
    const category = cleanCategoryPrefix(entry.category);
    const name = taxi ? 'Такси' : category.toLowerCase();
    if (!name || !isCashbackCategory(entry)) continue;
    const key = `${entry.bankId}::${name}`;
    if (restoring && !taxi && !corrected.has(key)) {
      map.set(entry.id, entry);
      continue;
    }
    const previous = map.get(key);
    if (taxi) {
      const upper = Math.max(previous?.percent ?? entry.percent, entry.percent);
      const lower = Math.min(
        previous?.minPercent ?? previous?.percent ?? entry.percent,
        entry.minPercent ?? entry.percent,
      );
      const upTo = Boolean(previous?.upTo || entry.upTo);
      map.set(key, {
        ...entry,
        category: 'Такси',
        percent: upper,
        upTo,
        minPercent: !upTo && lower < upper ? lower : undefined,
      });
      continue;
    }
    if (
      !previous ||
      entry.percent > previous.percent ||
      (entry.percent === previous.percent && entry.upTo && !previous.upTo)
    ) {
      map.set(key, { ...entry, category, minPercent: undefined });
    }
  }
  return Array.from(map.values());
}

export { isCashbackCategory, isTaxiCategory, dedupeEntries };
