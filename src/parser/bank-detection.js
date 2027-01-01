import { BANKS } from '../domain/banks.js';

function countRegex(re, text) {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  const copy = new RegExp(re.source, flags);
  let count = 0;
  let first = -1;
  let match;
  while ((match = copy.exec(text)) !== null) {
    if (match[0].length === 0) {
      copy.lastIndex += 1;
      continue;
    }
    if (first < 0) first = match.index;
    count += 1;
    if (count > 20) break;
  }
  return { count, first };
}

function detectBank(text, filename = '') {
  const source = `${filename}\n${text}`.toLowerCase().replace(/ё/g, 'е');
  let winner = { id: 'other', score: 0 };
  for (const bank of Object.values(BANKS)) {
    if (!bank.keywords.length) continue;
    let score = 0;
    let earliest = Infinity;
    for (const keyword of bank.keywords) {
      const result = countRegex(keyword.re, source);
      if (!result.count) continue;
      score += keyword.weight * (1 + Math.min(result.count - 1, 2) * 0.18);
      earliest = Math.min(earliest, result.first);
    }
    if (!score) continue;
    if (earliest < 650) score += 6;
    if (earliest < 160) score += 4;
    const nameLower = bank.name.toLowerCase();
    if (filename.toLowerCase().includes(nameLower)) score += 7;
    if (score > winner.score) winner = { id: bank.id, score };
  }
  // The selected categories screen shows the Alfa logo without a bank name.
  if (winner.id === 'other' && /ваши\s+к[еэ]шб[еэ]ки\s+и\s+скидки/u.test(source)
      && /выбранные\s+категории/u.test(source) && /действует\s+для\s+карт/u.test(source)) {
    return { id: 'alfa', score: 12 };
  }
  return winner;
}

export { detectBank };
