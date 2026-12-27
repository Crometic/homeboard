import { CATEGORIES, STORAGES, categoryById, guessCategory, suggestExpiry } from '../shared/shelf-life.js';
import { addDays, el, dateLabel } from '../shared/util.js';

// 각 폼은 { nodes, read() }를 돌려준다. 추가(item 없음)와 수정이 같은 폼을 쓴다.
const field = (label, input) => el('label', {}, label, input);
const text = (value, props = {}) => el('input', { type: 'text', maxLength: 40, autocomplete: 'off', value: value ?? '', ...props });

function shoppingForm(item) {
  const name = text(item?.name, { required: true });
  const qty = text(item?.qty, { maxLength: 15 });
  return {
    nodes: [el('div', { class: 'pair' }, field('살 것', name), field('수량 (선택)', qty))],
    read: () => ({ name: name.value.trim(), qty: qty.value.trim(), ...(!item && { done: false }) }),
  };
}

function memoForm(item) {
  const body = el('textarea', { rows: 3, maxLength: 100, required: true, value: item?.text ?? '' });
  const author = text(item?.author, { maxLength: 10 });
  return {
    nodes: [field('메모 (100자까지)', body), field('쓴 사람 (선택)', author)],
    read: () => ({ text: body.value.trim(), author: author.value.trim() }),
  };
}

function fridgeForm(item, today) {
  const name = text(item?.name, { required: true });
  const qty = text(item?.qty, { maxLength: 15 });
  const option = (value, label) => el('option', { value }, label);
  const category = el('select', {}, CATEGORIES.map((c) => option(c.id, c.label)));
  const storage = el('select', {}, STORAGES.map((s) => option(s, s)));
  const boughtOn = el('input', { type: 'date', value: item?.boughtOn || today });
  const expiresOn = el('input', { type: 'date', value: item?.expiresOn ?? '' });
  const summary = el('p', { class: 'suggestion' });
  category.value = categoryById(item?.category).id;
  storage.value = item?.storage || STORAGES[0];

  // 사람이 고친 값은 자동 제안이 덮어쓰지 않는다.
  let categoryFixed = Boolean(item);
  let source = item && item.expirySource !== 'auto' ? 'manual' : 'auto';

  const refresh = () => {
    if (!categoryFixed) category.value = guessCategory(name.value);
    if (source === 'auto') expiresOn.value = suggestExpiry({ category: category.value, storage: storage.value, boughtOn: boughtOn.value });
    const label = categoryById(category.value).label;
    if (!name.value.trim()) summary.textContent = '이름을 적으면 날짜를 제안합니다.';
    else if (!expiresOn.value) summary.textContent = `${label}, 날짜 없음`;
    else if (source === 'auto') summary.textContent = `${label}, 약 ${dateLabel(expiresOn.value)}까지 (자동 제안)`;
    else summary.textContent = `${label}, ${dateLabel(expiresOn.value)}까지`;
  };
  const setExpiry = (value) => { source = 'manual'; expiresOn.value = value; refresh(); };

  name.addEventListener('input', refresh);
  category.addEventListener('change', () => { categoryFixed = true; refresh(); });
  storage.addEventListener('change', refresh);
  boughtOn.addEventListener('change', refresh);
  expiresOn.addEventListener('change', () => setExpiry(expiresOn.value));
  refresh();

  return {
    nodes: [
      el('div', { class: 'pair' }, field('식품', name), field('수량 (선택)', qty)),
      summary,
      el('div', { class: 'buttons' },
        el('button', { type: 'button', onclick: () => setExpiry(addDays(expiresOn.value || today, 3)) }, '+3일'),
        el('button', { type: 'button', onclick: () => setExpiry('') }, '날짜 없음')),
      el('details', { open: Boolean(item) },
        el('summary', {}, '날짜·종류 직접 고르기'),
        field('먹어야 할 날짜 (포장에 적힌 날짜 우선)', expiresOn),
        el('div', { class: 'pair even' }, field('종류', category), field('보관', storage)),
        field('산 날', boughtOn)),
    ],
    read: () => ({
      name: name.value.trim(), qty: qty.value.trim(), category: category.value, storage: storage.value,
      boughtOn: boughtOn.value, expiresOn: expiresOn.value, expirySource: source,
    }),
  };
}

export function eventForm(today) {
  const title = text('', { required: true });
  const date = el('input', { type: 'date', value: today, min: today, required: true });
  const allDay = el('input', { type: 'checkbox' });
  const from = el('input', { type: 'time', value: '18:00', required: true });
  const to = el('input', { type: 'time', value: '19:00', required: true });
  const times = el('div', { class: 'pair even' }, field('시작', from), field('끝', to));
  allDay.addEventListener('change', () => {
    times.hidden = allDay.checked;
    from.disabled = to.disabled = allDay.checked;
  });
  from.addEventListener('change', () => {
    if (!from.value || to.value > from.value) return;
    const [h, m] = from.value.split(':');
    to.value = h === '23' ? '23:59' : `${String(Number(h) + 1).padStart(2, '0')}:${m}`;
  });
  return {
    nodes: [field('일정', title), field('날짜', date), el('label', { class: 'inline' }, allDay, '종일'), times],
    read: () => ({
      title: title.value.trim(),
      allDay: allDay.checked,
      start: allDay.checked ? date.value : `${date.value}T${from.value}`,
      end: allDay.checked ? addDays(date.value, 1) : `${date.value}T${to.value}`,
    }),
  };
}

export const ITEM_FORMS = { shopping: shoppingForm, fridge: fridgeForm, memo: memoForm };
