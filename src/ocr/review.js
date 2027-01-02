import { formatRate } from '../domain/rates.js';

function reviewReasons(parsed, entries) {
  const reasons = [];
  if (parsed.bank.id === 'other') reasons.push('Выберите банк');
  if (parsed.bank.id === 'ozon') {
    const expected = parsed.text.match(/(\d{1,2})\s+категори[йи]\s+с\s+ozon\s+premium/iu);
    if (expected && Number(expected[1]) !== entries.length) {
      reasons.push('На экране указано ' + expected[1] + ', найдено ' + entries.length);
    }
  }
  if (entries.some(e => !e.category)) reasons.push('Укажите название для ставки');
  if (entries.some(e => /[а-яё]\s+[a-z]{1,3}\s+[а-яё]|^[a-z]{1,3}\s+[а-яё]|\b[a-z]{1,3}\s*=\s*\d/iu.test(e.category)
    || /(?:стоматологии|творчества|для спорта)\s+[А-ЯЁ]/u.test(e.category))) {
    reasons.push('Проверьте названия категорий');
  }
  return reasons;
}

function reviewRows(parsed, entries) {
  const rows = entries.map(entry => ({ ...entry, rate: formatRate(entry) }));
  if (parsed.unmatchedRate) {
    rows.push({ ...parsed.unmatchedRate, category: '', rate: formatRate(parsed.unmatchedRate) });
  }
  return rows;
}

export { reviewReasons, reviewRows };
