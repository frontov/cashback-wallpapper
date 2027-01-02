import { $ } from '../shared/dom.js';
import { BANK_ORDER, BANKS } from '../domain/banks.js';
import { uid } from '../shared/text.js';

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
  const inputs = offer.rows.map(row => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'text';
    input.value = row.category;
    input.setAttribute('aria-label', 'Категория ' + (fields.children.length + 1));
    input.placeholder = 'Категория';
    input.maxLength = 62;
    input.autocomplete = 'off';
    label.append(input, (row.upTo ? 'до ' : '') + row.rate + '%');
    fields.append(label);
    return input;
  });
  if (offer.bankId === 'other') {
    bank.prepend(new Option('Выберите банк', ''));
    bank.value = '';
  }
  const apply = dialog.querySelector('button[value="apply"]');
  const validate = () => {
    apply.disabled = !bank.value || !inputs.some(input => input.value.trim());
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
    return offer.rows.map((row, i) => ({
      ...row, id: uid(), bankId: bank.value, category: inputs[i].value.trim(),
    })).filter(entry => entry.category);
  } finally {
    photo.removeAttribute('src');
    URL.revokeObjectURL(url);
    dialog.oninput = null;
    fields.replaceChildren();
  }
}

export { reviewImport };
