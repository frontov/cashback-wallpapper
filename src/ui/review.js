import { $ } from '../shared/dom.js';
import { BANK_ORDER, BANKS } from '../domain/banks.js';
import { uid } from '../shared/text.js';

import { parseRateInput } from '../domain/rates.js';

async function reviewImport(file, offer, index) {
  const dialog = $('#reviewDialog');
  const bank = $('#reviewBank');
  const fields = $('#reviewFields');
  const photo = $('#reviewPhoto');
  $('#reviewTitle').textContent = 'Проверьте снимок №' + (index + 1);
  $('#reviewReason').textContent = offer.reasons.join('. ');
  bank.replaceChildren(...BANK_ORDER.map(id => new Option(BANKS[id].name, id)));
  bank.value = offer.bankId;
  fields.replaceChildren();
  const inputs = [];
  function addRow(row) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = row.category;
    input.setAttribute('aria-label', 'Категория ' + (fields.children.length + 1));
    input.placeholder = 'Категория';
    input.maxLength = 62;
    input.autocomplete = 'off';
    const rate = document.createElement('input');
    rate.inputMode = 'decimal';
    rate.value = row.rate;
    rate.placeholder = 'Ставка';
    rate.maxLength = 12;
    rate.setAttribute('aria-label', 'Процент ' + (fields.children.length + 1));
    rate.className = 'review-rate';
    label.append(input, row.upTo ? 'до' : '', rate, '%');
    fields.append(label);
    inputs.push({ row, input, rate });
    return input;
  }
  offer.rows.forEach(addRow);
  const add = document.createElement('button');
  add.type = 'button';
  add.id = 'reviewAdd';
  add.textContent = '+ Добавить категорию';
  fields.after(add);
  add.onclick = () => addRow({ category: '', rate: '', upTo: false }).focus();
  if (offer.bankId === 'other') {
    bank.prepend(new Option('Выберите банк', ''));
    bank.value = '';
  }
  const apply = dialog.querySelector('button[value="apply"]');
  const validate = () => {
    const filled = inputs.filter(({ input }) => input.value.trim());
    apply.disabled = !bank.value || !filled.length || filled.some(({ rate }) => !parseRateInput(rate.value, true));
  };
  dialog.oninput = validate;
  validate();
  const url = URL.createObjectURL(file);
  photo.src = url;
  dialog.returnValue = '';
  try {
    await new Promise(resolve => {
      dialog.addEventListener('close', resolve, { once: true });
      dialog.showModal();
    });
    if (dialog.returnValue === 'skip') return [];
    if (dialog.returnValue !== 'apply') return null;
    return inputs.map(({ row, input, rate }) => ({
      ...row, ...parseRateInput(rate.value, true), rate: rate.value,
      id: uid(), bankId: bank.value, category: input.value.trim(),
    })).filter(entry => entry.category);
  } finally {
    photo.removeAttribute('src');
    URL.revokeObjectURL(url);
    dialog.oninput = null;
    add.remove();
    fields.replaceChildren();
  }
}

export { reviewImport };
