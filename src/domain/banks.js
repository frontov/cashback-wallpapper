const BANKS = {
  sber: {
    id: 'sber',
    name: 'СберБанк',
    short: 'Сбер',
    keywords: [
      { re: /сбер\s*банк/iu, weight: 12 },
      { re: /сбербанк/iu, weight: 12 },
      { re: /sber\s*bank/iu, weight: 12 },
      { re: /сберпрайм|сберпремьер|сберспасибо/iu, weight: 7 },
      { re: /(^|[^a-zа-яё])сбер(?![a-zа-яё])/iu, weight: 6 },
      { re: /(^|[^a-zа-яё])sber(?![a-zа-яё])/iu, weight: 6 },
    ],
    glyph: ['M20.1 8.1A8.5 8.5 0 1 0 20.2 15', 'M8.4 12.2l2.4 2.4 4.8-5.1'],
  },
  tbank: {
    id: 'tbank',
    name: 'Т-Банк',
    short: 'Т-Банк',
    keywords: [
      { re: /(^|[^a-zа-яё])[tт][\s\-–—]*[bбв][aа][hnн][kк](?![a-zа-яё])/iu, weight: 12 },
      { re: /тинькофф/iu, weight: 11 },
      { re: /tinkoff/iu, weight: 11 },
    ],
    glyph: [
      'M12 3.1l7.1 2.6v5.2c0 4.4-2.9 7.8-7.1 9.1-4.2-1.3-7.1-4.7-7.1-9.1V5.7L12 3.1z',
      'M9 8.7h6M12 8.7v6.8',
    ],
  },
  yandex: {
    id: 'yandex',
    name: 'Яндекс Пэй',
    short: 'Яндекс Пэй',
    keywords: [
      { re: /яндекс\s*(пэй|пей|банк)/iu, weight: 12 },
      { re: /yandex\s*(pay|bank)/iu, weight: 12 },
      { re: /яндекс\s*плюс|yandex\s*plus/iu, weight: 7 },
      { re: /(^|[^a-zа-яё])яндекс(?![a-zа-яё])/iu, weight: 6 },
      { re: /(^|[^a-zа-яё])yandex(?![a-zа-яё])/iu, weight: 6 },
    ],
    glyph: ['M8.1 5.2l3.9 6 3.9-6M12 11.2v7.6', 'M12 9.4a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z'],
  },
  ozon: {
    id: 'ozon',
    name: 'Ozon Банк',
    short: 'Ozon',
    keywords: [
      { re: /ozon\s*(банк|bank)/iu, weight: 12 },
      { re: /озон\s*(банк|bank)/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])ozon(?![a-zа-яё])/iu, weight: 6 },
      { re: /(^|[^a-zа-яё])озон(?![a-zа-яё])/iu, weight: 6 },
    ],
    glyph: ['M12 4.2a7.8 7.8 0 1 0 0 15.6 7.8 7.8 0 0 0 0-15.6z', 'M8.2 15.8L15.8 8.2'],
  },
  mts: {
    id: 'mts',
    name: 'МТС Банк',
    short: 'МТС',
    keywords: [
      { re: /мтс\s*банк/iu, weight: 12 },
      { re: /mts\s*bank/iu, weight: 12 },
      // OCR often reads the tilted card logo as mixed Latin lookalikes:
      // «MITC БАНК», «MIRC банк», «MTC bank».
      { re: /(^|[^a-zа-яё])[mм][iи1]?[tтr][cсs]\s*[bб][aа][hnн][kк]/iu, weight: 13 },
      { re: /(^|[^a-zа-яё])мтс(?![a-zа-яё])/iu, weight: 6 },
      { re: /(^|[^a-zа-яё])mts(?![a-zа-яё])/iu, weight: 6 },
      { re: /(^|[^a-zа-яё])[mм][iи1][tтr][cсs](?![a-zа-яё])/iu, weight: 8 },
    ],
    glyph: ['M7.2 17.5V7.2l4.8 5.6 4.8-5.6v10.3'],
  },
  alfa: {
    id: 'alfa',
    name: 'Альфа-Банк',
    short: 'Альфа',
    keywords: [
      { re: /альфа[\s-]*банк/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])alfa(?![a-zа-яё])/iu, weight: 8 },
      { re: /(^|[^a-zа-яё])альфа(?![a-zа-яё])/iu, weight: 7 },
    ],
    glyph: ['M4.7 19L12 4.8 19.3 19M8.3 13.4h7.4'],
  },
  vtb: {
    id: 'vtb',
    name: 'ВТБ',
    short: 'ВТБ',
    keywords: [
      { re: /(^|[^a-zа-яё])втб(?![a-zа-яё])/iu, weight: 10 },
      { re: /(^|[^a-zа-яё])vtb(?![a-zа-яё])/iu, weight: 10 },
    ],
    glyph: ['M4 6.4l8 13.2 8-13.2M7.7 6.4h8.6'],
  },
  gazprom: {
    id: 'gazprom',
    name: 'Газпромбанк',
    short: 'Газпром',
    keywords: [
      { re: /газпром\s*банк|газпромбанк/iu, weight: 12 },
      { re: /gazprom\s*bank/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])гпб(?![a-zа-яё])/iu, weight: 7 },
    ],
    glyph: [
      'M12 3.5c.6 3.2 4.6 5 4.6 9a4.6 4.6 0 0 1-9.2 0c0-1.7.8-3 2.1-4.4.3 1.4.9 2.4 2.1 3 .4-2.5.1-4.4.4-7.6z',
    ],
  },
  raiffeisen: {
    id: 'raiffeisen',
    name: 'Райффайзен',
    short: 'Райффайзен',
    keywords: [
      { re: /райффайзен|райфайзен/iu, weight: 11 },
      { re: /raiffeisen/iu, weight: 11 },
    ],
    glyph: [
      'M9.4 4.3h5.2a4.7 4.7 0 0 1 4.7 4.7v5.2a4.7 4.7 0 0 1-4.7 4.7H9.4a4.7 4.7 0 0 1-4.7-4.7V9a4.7 4.7 0 0 1 4.7-4.7z',
      'M9.6 8.4h4.8M9.6 15.6h4.8',
    ],
  },
  sovcom: {
    id: 'sovcom',
    name: 'Совкомбанк',
    short: 'Совком',
    keywords: [
      { re: /совком\s*банк|совкомбанк/iu, weight: 12 },
      { re: /sovcom\s*bank/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])совком(?![a-zа-яё])/iu, weight: 6 },
    ],
    glyph: ['M12 4.2a7.8 7.8 0 1 0 0 15.6 7.8 7.8 0 0 0 0-15.6z', 'M8.4 9.4h7.2M8.4 14.6h7.2'],
  },
  psb: {
    id: 'psb',
    name: 'ПСБ',
    short: 'ПСБ',
    keywords: [
      { re: /промсвязьбанк/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])псб(?![a-zа-яё])/iu, weight: 10 },
    ],
    glyph: ['M6.2 5.5h11.6v13H6.2z', 'M12 8v8M8 12h8'],
  },
  ross: {
    id: 'ross',
    name: 'Росбанк',
    short: 'Росбанк',
    keywords: [
      { re: /рос\s*банк|росбанк/iu, weight: 11 },
      { re: /rosbank/iu, weight: 11 },
    ],
    glyph: [
      'M5.2 17.8c.2-3.6 3-6.4 6.8-6.4s6.6 2.8 6.8 6.4',
      'M3.8 19.8h16.4',
      'M9.2 11.4V8.8M14.8 11.4V8.8',
    ],
  },
  domrf: {
    id: 'domrf',
    name: 'ДОМ.РФ',
    short: 'ДОМ.РФ',
    keywords: [
      { re: /дом\s*\.?\s*рф/iu, weight: 10 },
      { re: /домрф/iu, weight: 10 },
    ],
    glyph: ['M4 11.2L12 4l8 7.2M6.3 9.5V20h11.4V9.5', 'M10.2 20v-5h3.6v5'],
  },
  uralsib: {
    id: 'uralsib',
    name: 'Уралсиб',
    short: 'Уралсиб',
    keywords: [
      { re: /уралсиб/iu, weight: 10 },
      { re: /uralsib/iu, weight: 10 },
    ],
    glyph: [
      'M3.5 18.5l5.8-9.2 3 4.2 2.2-3.4 6 8.4H3.5z',
      'M17.8 5.4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z',
    ],
  },
  akbars: {
    id: 'akbars',
    name: 'Ак Барс Банк',
    short: 'Ак Барс',
    keywords: [
      { re: /ак\s*барс/iu, weight: 11 },
      { re: /ak\s*bars/iu, weight: 11 },
    ],
    glyph: [
      'M12 3.5l7 2.8v5c0 4.2-2.8 7.5-7 8.7-4.2-1.2-7-4.5-7-8.7v-5l7-2.8z',
      'M12 7l1.1 2.9L16 11l-2.9 1.1L12 15l-1.1-2.9L8 11l2.9-1.1L12 7z',
    ],
  },
  spb: {
    id: 'spb',
    name: 'Банк Санкт-Петербург',
    short: 'Банк СПб',
    keywords: [
      { re: /банк\s*санкт[\s-]*петербург/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])бспб(?![a-zа-яё])/iu, weight: 8 },
    ],
    glyph: ['M4 15c2.2-4.5 5.1-6.7 8-6.7s5.8 2.2 8 6.7M4 15v4M20 15v4M8 12.8v6.2M16 12.8v6.2M12 10.6v8.4'],
  },
  yoomoney: {
    id: 'yoomoney',
    name: 'ЮMoney',
    short: 'ЮMoney',
    keywords: [
      { re: /юmoney|ю\s*money/iu, weight: 11 },
      { re: /юмани/iu, weight: 10 },
    ],
    glyph: ['M12 4.2a7.8 7.8 0 1 0 0 15.6 7.8 7.8 0 0 0 0-15.6z', 'M8.7 8.2l3.3 4 3.3-4M12 12.2v4.2'],
  },
  wildberries: {
    id: 'wildberries',
    name: 'ВБ Банк',
    short: 'ВБ Банк',
    keywords: [
      { re: /вб\s*банк|wildberries\s*банк|вайлдберриз\s*банк/iu, weight: 12 },
      { re: /(^|[^a-zа-яё])вб(?![a-zа-яё])/iu, weight: 5 },
    ],
    glyph: ['M3.8 6.5l3 11 3.2-8 3.2 8 3-11'],
  },
  otp: {
    id: 'otp',
    name: 'ОТП Банк',
    short: 'ОТП',
    keywords: [
      { re: /отп\s*банк/iu, weight: 11 },
      { re: /(^|[^a-zа-яё])otp(?![a-zа-яё])/iu, weight: 9 },
    ],
    glyph: ['M12 4.5l7.5 4.3v6.4L12 19.5l-7.5-4.3V8.8L12 4.5z', 'M9.1 9.2h5.8M9.1 14.8h5.8'],
  },
  other: {
    id: 'other',
    name: 'Другой банк',
    short: 'Другой',
    keywords: [],
    glyph: ['M3.5 9.5L12 4l8.5 5.5H3.5zM5.5 10.5v6.5M9.8 10.5v6.5M14.2 10.5v6.5M18.5 10.5v6.5M3.5 19.5h17'],
  },
};

const BANK_ORDER = Object.keys(BANKS);
function bankById(id) {
  return BANKS[id] || BANKS.other;
}

export { BANKS, BANK_ORDER, bankById };
