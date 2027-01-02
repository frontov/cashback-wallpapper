import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCashbackText } from '../src/parser/cashback.js';
import { dedupeEntries } from '../src/domain/categories.js';
import { formatRate } from '../src/domain/rates.js';

test('Такси объединяется в диапазон только внутри одного банка', () => {
  const yandex = parseCashbackText('Яндекс Пэй\nКомфорт 3%\nUltima 7%', {});
  const tbank = parseCashbackText('Т-Банк\n5% Такси', {});
  const entries = dedupeEntries([...yandex.entries, ...tbank.entries]);
  assert.deepEqual(
    entries.map((entry) => [entry.bankId, entry.category, formatRate(entry)]),
    [
      ['yandex', 'Такси', '3–7'],
      ['tbank', 'Такси', '5'],
    ],
  );
});

test('Парсер очищает названия и пропускает системный текст', () => {
  const { entries } = parseCashbackText('Яндекс Пэй\n10:02\nЯндекс Лавка 2 5%\nО Супермаркеты 7%', {});
  assert.deepEqual(
    entries.map((entry) => [entry.category, entry.percent]),
    [
      ['Яндекс Лавка', 5],
      ['Супермаркеты', 7],
    ],
  );
});

test('При восстановлении списка удаляются уровни МТС и ложное название Ozon', () => {
  const main = { id: '1', bankId: 'mts', category: 'АЗС, парковки, платные дороги', percent: 5 };
  const entries = dedupeEntries(
    [
      main,
      { id: '2', bankId: 'mts', category: 'Уровне Private', percent: 2 },
      { id: '3', bankId: 'mts', category: 'Уровне Плюс', percent: 1.25 },
      { id: '5', bankId: 'alfa', category: 'Wp = 4', percent: 5 },
      { id: '4', bankId: 'ozon', category: 'Kelwut', percent: 7 },
    ],
    true,
  );
  assert.deepEqual(entries, [main]);
});

test('Парсер обрабатывает координаты слов из блоков распознавания', () => {
  const words = ['Т-Банк', '5%', 'Аптеки'].map((text, index) => ({
    text,
    confidence: 98,
    bbox: { x0: 0, x1: 80, y0: index * 40, y1: index * 40 + 20 },
  }));
  const blocks = [{ paragraphs: [{ lines: [{ words }] }] }];
  const { entries } = parseCashbackText('Т-Банк\n5% Аптеки', { blocks });
  assert.deepEqual(
    entries.map((entry) => [entry.bankId, entry.category, entry.percent]),
    [['tbank', 'Аптеки', 5]],
  );
});

test('Иконка перед супермаркетами исчезает при импорте и восстановлении списка', () => {
  const { entries } = parseCashbackText('Яндекс Пэй\nА ) Супермаркеты 5%', {});
  assert.deepEqual(entries.map(entry => entry.category), ['Супермаркеты']);

  const restored = dedupeEntries([
    { id: '1', bankId: 'yandex', category: 'А ) Супермаркеты', percent: 5 },
    { id: '2', bankId: 'yandex', category: 'A)Супермаркеты', percent: 3 },
    { id: '3', bankId: 'sber', category: 'Супермаркеты', percent: 2 },
  ], true);
  assert.deepEqual(restored.map(entry => [entry.bankId, entry.category, entry.percent]), [
    ['yandex', 'Супермаркеты', 5],
    ['sber', 'Супермаркеты', 2],
  ]);
});

test('Альфа-Банк без названия: ставки над карточками, последняя карточка в отдельной строке', () => {
  const rows = [
    ['Ваши кэшбэки и скидки'],
    ['Всё в одном разделе'],
    ['Выбранные категории'],
    ['1% v', '5% v'],
    ['За все покупки', 'Кафе и рестораны'],
    ['Wp = 4'],
    ['5% v'],
    ['Wp = 4'],
    ['Активный отдых'],
    ['Действует для карт'],
  ];
  const words = rows.flatMap((row, i) => row.map((text, col) => ({
    text, confidence: 95,
    bbox: { x0: col * 400, x1: col * 400 + 150, y0: i * 40, y1: i * 40 + 20 },
  })));
  const blocks = [{ paragraphs: [{ lines: [{ words }] }] }];
  const { entries } = parseCashbackText('', { blocks });
  assert.deepEqual(entries.map(e => [e.bankId, e.category, e.percent]), [
    ['alfa', 'Все покупки', 1],
    ['alfa', 'Кафе и рестораны', 5],
    ['alfa', 'Активный отдых', 5],
  ]);
});

test('МТС: ставка справа между названием и описанием', () => {
  const words = [
    ['Повышенный кешбэк в январе', 20, 0],
    ['Здоровье', 80, 80],
    ['7%', 450, 98],
    ['Клиники и стоматологии', 80, 116],
    ['Спорттовары', 80, 180],
    ['7%', 450, 198],
    ['Магазины товаров для спорта', 80, 216],
  ].map(([text, x0, y0]) => ({
    text, confidence: 99, bbox: { x0, y0, x1: x0 + 50, y1: y0 + 20 },
  }));
  const blocks = [{ paragraphs: [{ lines: [{ words }] }] }];
  const { entries } = parseCashbackText('', { blocks });
  assert.deepEqual(entries.map(e => [e.bankId, e.category, e.percent]), [
    ['mts', 'Здоровье', 7],
    ['mts', 'Спорттовары', 7],
  ]);
});

test('Ozon: временная акция после списка не попадает в категории', () => {
  const { entries } = parseCashbackText('Ozon\n5% Фастфуд\n5% в супермаркетах\nдо 3 января', {});
  assert.deepEqual(entries.map(e => e.category), ['Фастфуд']);
});

test('Яндекс Пэй: лишние буквы перед супермаркетами', () => {
  const { entries } = parseCashbackText('Яндекс Пэй\nNI p Супермаркеты 5%', {});
  assert.equal(entries[0].category, 'Супермаркеты');
});
