import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewReasons, reviewRows } from '../src/ocr/review.js';
import { parseCashbackText } from '../src/parser/cashback.js';

test('Неизвестный банк и ставка без названия требуют проверки', () => {
  const parsed = parseCashbackText('5% Аптеки\n7%', {});
  const rows = reviewRows(parsed, parsed.entries);
  assert.equal(rows.at(-1).category, '');
  assert.equal(rows.at(-1).rate, '7');
  assert.equal(reviewReasons(parsed, rows).length, 2);
});

test('Количество категорий сверяется с заголовком Ozon Premium', () => {
  const parsed = parseCashbackText('Ozon\n5 категорий с Ozon Premium\n5% Фастфуд', {});
  assert.equal(reviewReasons(parsed, parsed.entries).length, 1);
});

test('Склеенные описания и лишние буквы требуют проверки', () => {
  const parsed = { bank: { id: 'mts' } };
  for (const category of ['Клиники и стоматологии Спорттовары', 'Хобби и P развлечения']) {
    assert.equal(reviewReasons(parsed, [{ category }]).length, 1);
  }
});
