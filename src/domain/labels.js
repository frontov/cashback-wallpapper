import { normalizeSpace } from '../shared/text.js';

const CYR_LOOKALIKES = {
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  T: 'Т',
  X: 'Х',
  Y: 'У',
  a: 'а',
  c: 'с',
  e: 'е',
  o: 'о',
  p: 'р',
  x: 'х',
  y: 'у',
};

function fixMixedLookalikes(value) {
  return value
    .split(/(\s+)/)
    .map((token) => {
      if (!/[А-Яа-яЁё]/.test(token) || !/[A-Za-z]/.test(token)) return token;
      return token.replace(/[A-Za-z]/g, (ch) => CYR_LOOKALIKES[ch] || ch);
    })
    .join('');
}

function fixDigitLookalikes(value) {
  return value
    .split(/(\s+)/)
    .map((token) => {
      if (!/\d/.test(token) || !/[A-Za-z]/.test(token) || /[А-Яа-яЁё]/.test(token)) return token;
      const mapped = token.replace(/[A-Za-z]/g, (ch) => CYR_LOOKALIKES[ch] || ch).replace(/3/g, 'З');
      return /[A-Za-z]/.test(mapped) ? token : mapped;
    })
    .join('');
}

function normalizeOcrText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[％﹪]/g, '%')
    .replace(/[«»„“”]/g, '"')
    .replace(/[—–−]/g, '-')
    .replace(/[·•●◦▪]/g, '•')
    .replace(/(\d)\s*[°º]\s*[/\\]\s*[оo0О]/gu, '$1%')
    .replace(/(^|[^А-Яа-яЁёA-Za-z])[Зз](?=\d)/gu, (match, prefix) => `${prefix}3`)
    .replace(/(\d)\s*[OoОо]\s*(?=[%]|[.,]\d)/gu, (match, digit) => `${digit}0`)
    .replace(/(\d)\s*[Зз]\s*(?=[%])/gu, (match, digit) => `${digit}3`)
    .replace(/(^|[^\p{L}])[Зз]\s*(?=%)/gu, (match, prefix) => `${prefix}3`)
    .replace(/(\d)[,.](\d{1,2})\s*%(?!\p{L})/gu, '$1.$2%')
    .replace(/(\d)\s+%/g, '$1%')
    .replace(/[ \t]+/g, ' ');
}

function cleanLine(raw) {
  let s = normalizeSpace(raw);
  s = s.replace(/^[|•·*]+(?=\s|[\p{L}\p{N}])/u, '').trim();
  s = s.replace(/^[—–-]\s+/, '').trim();
  s = s.replace(/\s+[|•·]+$/u, '').trim();
  return s;
}

function isStatusOrSystemLine(line, index, total) {
  const s = line.toLowerCase().replace(/ё/g, 'е').trim();
  if (!s) return true;
  if (/^\d{1,2}[:.]\d{2}(\s|$)/u.test(s) && s.length < 48) return true;
  if (/^(пн|вт|ср|чт|пт|сб|вс)[,.\s]/u.test(s) && s.length < 50) return true;
  if (/^(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)[,.\s]/u.test(s) && s.length < 60)
    return true;
  if (
    /^\d{1,2}\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)/u.test(
      s,
    ) &&
    s.length < 40
  )
    return true;
  if (/^(батарея|battery|сеть|network|сигнал|wi-?fi|lte|5g|4g|3g)(\s|$)/u.test(s) && s.length < 45)
    return true;
  if (/^[\d\s%.,:+\-–—/\\|•·()\[\]]+$/u.test(s)) {
    if (/%/u.test(s)) {
      return /^100\s*%$/.test(s) && (index < 4 || index >= total - 2);
    }
    return true;
  }
  if (/^все$/u.test(s)) return true;
  if (
    /^(назад|готово|сохранить|отмена|закрыть|продолжить|подробнее|условия|выбрать|изменить|поделиться|настройки|профиль|главная|платежи|история|переводы|поддержка|чат|выйти)(\s|$)/u.test(
      s,
    ) &&
    s.length < 42
  )
    return true;
  if (/(аккумулятор|заряд|уровень сигнала|мобильный интернет)/u.test(s) && s.length < 55) return true;
  return false;
}

const JUNK_LABELS = new Set([
  'ваш',
  'мой',
  'наш',
  'общий',
  'итого',
  'максимальный',
  'повышенный',
  'стандартный',
  'базовый',
  'любимый',
  'выберите',
  'выбрать',
  'акция',
  'акции',
  'условия',
  'условие',
  'подробнее',
  'предложение',
  'кэшбэк',
  'кешбэк',
  'кэшбэк и бонусы',
  'кэшбэк и баллы',
  'кэшбэк баллами',
  'кэшбэк рублями',
  'категории',
  'категория',
  'категории кэшбэка',
  'категории кешбэка',
  'все категории',
  'мои категории',
  'этого месяца',
  'в этом месяце',
  'категории этого месяца',
  'категории месяца',
  'категории на месяц',
  'категории на этот месяц',
  'ваши категории',
  'ваши категории кэшбэка',
  'выберите категории',
  'выберите категории кэшбэка',
  'выберите категории кешбэка',
  'выберите до 5 категорий',
  'любимые категории',
  'повышенный кэшбэк',
  'максимальный кэшбэк',
  'стандартный кэшбэк',
  'базовый кэшбэк',
  'кэшбэк месяца',
  'кэшбэк этого месяца',
  'ваш кэшбэк',
  'ваш кешбэк',
  'мой кэшбэк',
  'доступный кэшбэк',
  'настройки',
  'настройки кэшбэка',
  'настройки кешбэка',
  'профиль',
  'главная',
  'платежи',
  'история',
  'переводы',
  'квартплата',
  'поддержка',
  'чат с банком',
  'безопасность',
  'уведомления',
  'документы',
  'о банке',
  'тарифы',
  'отделения и банкоматы',
  'назад',
  'готово',
  'сохранить',
  'продолжить',
  'подробнее',
  'условия',
  'условия акции',
  'все',
  'выбрать',
  'изменить',
  'отмена',
  'закрыть',
  'поделиться',
  'информация',
  'подключить',
  'оформить',
  'получить',
  'открыть',
  'смотреть все',
  'показать ещё',
  'ещё',
  'на главную',
  'ввести промокод',
  'применить',
  'узнать подробнее',
  'как это работает',
  'часто задаваемые вопросы',
  'поддержка',
  'выйти',
  'уведомления',
  'бонусы',
  'баллы',
  'баллами',
  'рублями',
  'скидка',
  'скидки',
  'скидки и акции',
  'акции',
  'выгода',
  'предложение',
  'специальное предложение',
  'персональное предложение',
  'промокод',
  'кэшбэк за покупки',
  'кэшбэк на все покупки',
  'на все покупки',
  'на всё',
  'на все',
  'на любые покупки',
  'на любой выбор',
  'в категории',
  'по карте',
  'с картой',
  'для новых клиентов',
  'новым клиентам',
  'информация об акции',
  'правила акции',
  'далее',
  'пропустить',
  'принять',
  'разрешить',
  'запретить',
]);

const FINE_PRINT_RE =
  /(подробнее|условия|условиях|правила|информаци[яию]|предложени[еяю]|начисля|начислен|лимит|максимальн\w*\s+сумм|минимальн\w*\s+сумм|ежемесячно|в\s+месяц|за\s+месяц|календарн|период|остаток|банк\s+оставляет|не\s+является|распространяется|действует|суммарн|с\s+учетом|в\s+зависимости|подлежит|участник|регистрац|только\s+для|при\s+условии|не\s+более|не\s+менее|например|уточняйте|количество|балл(ов|ы)|рубл(ей|ях|и)|тариф|комисси|кэшбэк\s+начисл|является|начисляется|начисляются|предоставляется|составляет|может\s+(быть|составлять)|могут|будет|будут|доступн|необходим|требуется)/iu;

function cleanCategoryPrefix(value) {
  // Bank icons and the external-link arrow can appear as stray OCR tokens.
  const label = normalizeSpace(value);
  if (/^(?:(?:bd|бд|вd|bд|[оo0])\s+|[аaи]\s*[\\/]?\s*\)\s*)супермаркеты$/iu.test(label)) {
    return 'Супермаркеты';
  }
  if (/^[a-z]{1,3}\s+[a-zа-яё]\s+супермаркеты$/iu.test(label)) return 'Супермаркеты';
  if (/^яндекс\s+лавка\s+2$/iu.test(label)) return 'Яндекс Лавка';
  return label;
}

function normalizeCategory(value) {
  let s = normalizeSpace(value);
  s = s.replace(/^[^\p{L}\p{N}(]+/u, '');
  s = s.replace(/[\s&|•·]+\s*$/u, '');
  s = s.replace(/\s+\+\s*$/u, '');
  s = s.replace(/[^\p{L}\p{N})+]+$/u, '');
  while (s.endsWith(')') && (s.match(/\(/g) || []).length < (s.match(/\)/g) || []).length) {
    s = s.replace(/\)\s*$/, '').replace(/[^\p{L}\p{N})+]+$/u, '');
  }
  s = s.replace(/\s*[—–-]\s*\+\s*$/u, '+');
  s = s.replace(/(?:\s+[A-Za-zА-Яа-яЁё])+\s*$/u, '');
  s = s.replace(/[.,;:!?]+\s*$/u, '');
  s = s.replace(/\s+(до|от)$/iu, '');
  s = s.replace(/^(до|от)$/iu, '');
  s = s.replace(/\s+(кэшбэк|кешбэк|баллами|баллов|баллы)$/iu, '');
  s = s.replace(/^(категория|категории)\s*[:\-—]?\s*/iu, '');
  s = fixMixedLookalikes(s);
  s = fixDigitLookalikes(s);
  s = s.replace(/\s{2,}/g, ' ').trim();
  s = cleanCategoryPrefix(s);
  if (s && /^[а-яёa-z]/iu.test(s)) s = s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}

function categoryKey(value) {
  return normalizeCategory(value)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\+/g, ' plus ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEquationFragment(value) {
  return /^[a-zа-яё]{1,3}\s*[=＝]\s*\d+$/iu.test(normalizeSpace(value));
}

function isJunkCategory(value) {
  const raw = normalizeSpace(value);
  if (!raw) return true;
  if (isEquationFragment(raw)) return true;
  if (raw.length < 2 || raw.length > 62) return true;
  const letterCount = (raw.match(/\p{L}/gu) || []).length;
  if (letterCount < 2) return true;
  if (/[₽$€]|(?:\d+\s*(?:руб|rub)|руб(?:\.|лей|лях|ля))/iu.test(raw)) return true;
  if (/[%]/u.test(raw)) return true;
  if (/^\d/u.test(raw) && letterCount < 3) return true;
  if (/\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?/u.test(raw)) return true;
  const lower = raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,;:!?()"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (JUNK_LABELS.has(lower)) return true;
  if (lower.length < 3) return true;
  const words = lower.split(' ').filter(Boolean);
  if (words.length > 8) return true;
  if (FINE_PRINT_RE.test(lower)) return true;
  if (/^до\s+\d[\d\s]*(бонус\p{L}*|балл\p{L}*|руб\p{L}*|кешбэк\p{L}*|кэшбэк\p{L}*)/iu.test(lower))
    return true;
  if (/^\d[\d\s]*(бонус\p{L}*|балл\p{L}*)\b/u.test(lower)) return true;
  if (/(бесплатн\p{L}*\s+(premium|премиум|подписк\p{L}*)|(premium|премиум)\s+на\s+\d+\s+месяц)/iu.test(lower))
    return true;
  if (/^(\d+\s+)?(месяц|месяца|месяцев|мес\.?|дн\p{L}*|дней|дня)$/iu.test(lower)) return true;
  if (
    /^\d+\s+(категори\p{L}*|банк\p{L}*|балл\p{L}*|рубл\p{L}*|дн\p{L}*|день|дня|месяц\p{L}*)\b/iu.test(lower)
  )
    return true;
  if (
    /^(ваш|мой|наш|общий|итого|максимальный|повышенный|стандартный|базовый|любимый)\s+(кэшбэк|кешбэк)/iu.test(
      lower,
    )
  )
    return true;
  if (/^(кэшбэк|кешбэк)(\s|$)/iu.test(lower)) return true;
  if (/^(на|во|в|за|для|при|по)\s+(все|всё|любые|любой|все покупки)/iu.test(lower)) return true;
  if (/^(кнопка|поле|вкладка|экран|страница|раздел|меню|список|карта|счет|счёт)$/iu.test(lower)) return true;
  if (/[.!?]$/u.test(raw) && words.length > 3) return true;
  if (words.length > 3 && raw === raw.toUpperCase()) return true;
  if (/(^|[\s-])(банк|bank)$/iu.test(lower) && words.length <= 2) return true;
  if (
    /^(яндекс|сбер|сбербанк|т-?банк|тинькофф|tinkoff|ozon|озон|мтс|mts|альфа|alfa|втб|vtb|газпромбанк|райффайзен|совкомбанк|росбанк|псб|юmoney|юмани)(\s+банк)?$/iu.test(
      lower,
    )
  )
    return true;
  if (/^(банк|банки|банковские карты|карты|кредиты|ипотека|инвестиции|страхование)$/iu.test(lower))
    return true;
  return false;
}

function normalizeSuffixCategory(value) {
  let s = normalizeSpace(value);
  s = s.replace(/^[,.;:•·|—–-]+\s*/u, '');
  s = s.replace(/^[HН][AaАа]\s+/u, 'На ');
  s = s.replace(/^(на|в|во|за|для|по)\s+/iu, '');
  s = s.replace(/^(покупки|оплату|оплата)\s+(в|во|на|за)\s+/iu, '');
  return normalizeCategory(s);
}

export {
  normalizeOcrText,
  cleanLine,
  isStatusOrSystemLine,
  normalizeCategory,
  categoryKey,
  cleanCategoryPrefix,
  isEquationFragment,
  isJunkCategory,
  normalizeSuffixCategory,
};
