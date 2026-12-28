import { STEP_ICONS } from './icons.js';
import { EVERY_DAY, SLOTS } from './kids.js';
import { CATEGORIES, STORAGES, categoryById, guessCategory, suggestExpiry } from './shelf-life.js';
import { WEEKDAYS, addDays, dateLabel, diffDays, el } from './util.js';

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

// 끝나는 날은 고칠 때만 보인다. 여러 날에 걸친 일정을 고쳐도 길이가 줄지 않게 하기 위해서다.
function eventForm(item, today) {
  const day = item ? item.start.slice(0, 10) : today;
  const timed = item && !item.allDay;
  const title = text(item?.title, { required: true, maxLength: Math.max(40, item?.title.length ?? 0) });
  const date = el('input', { type: 'date', value: day, min: item ? undefined : today, required: true });
  const lastDay = el('input', { type: 'date', value: !item ? day : timed ? item.end.slice(0, 10) : addDays(item.end, -1), min: day, required: true });
  const allDay = el('input', { type: 'checkbox', checked: Boolean(item?.allDay) });
  const from = el('input', { type: 'time', value: timed ? item.start.slice(11) : '18:00', required: true });
  const to = el('input', { type: 'time', value: timed ? item.end.slice(11) : '19:00', required: true });
  const times = el('div', { class: 'pair even' }, field('시작', from), field('끝', to));
  const showTimes = () => {
    times.hidden = allDay.checked;
    from.disabled = to.disabled = allDay.checked;
  };
  allDay.addEventListener('change', showTimes);
  showTimes();
  let shown = day;
  date.addEventListener('change', () => {
    if (!date.value) return;
    lastDay.min = date.value;
    lastDay.value = addDays(lastDay.value || shown, diffDays(shown, date.value));
    shown = date.value;
  });
  from.addEventListener('change', () => {
    if (!from.value || lastDay.value > date.value || to.value > from.value) return;
    const [h, m] = from.value.split(':');
    to.value = h === '23' ? '23:59' : `${String(Number(h) + 1).padStart(2, '0')}:${m}`;
  });
  return {
    nodes: [
      field('일정', title),
      item ? el('div', { class: 'pair even' }, field('날짜', date), field('끝나는 날', lastDay)) : field('날짜', date),
      el('label', { class: 'inline' }, allDay, '종일'),
      times,
      item?.repeats ? el('p', { class: 'sub' }, '반복 일정입니다. 이 날짜 것만 바뀝니다. 전체를 바꾸려면 구글 캘린더에서 고쳐 주세요.') : null,
    ],
    read: () => ({
      title: title.value.trim(),
      allDay: allDay.checked,
      start: allDay.checked ? date.value : `${date.value}T${from.value}`,
      end: allDay.checked ? addDays(lastDay.value, 1) : `${lastDay.value}T${to.value}`,
    }),
  };
}

function select(value, options) {
  const node = el('select', {}, options.map(([id, label]) => el('option', { value: id }, label)));
  node.value = value;
  return node;
}

function supplyForm(item) {
  const title = text(item?.title, { required: true });
  const picked = item?.when.split(',') ?? [];
  const days = WEEKDAYS.map((day) => el('input', { type: 'checkbox', value: day, checked: picked.includes(day) }));
  return {
    nodes: [
      field('챙길 것', title),
      el('fieldset', { class: 'days' }, el('legend', {}, '요일 (고르지 않으면 매일)'), days.map((day) => el('label', {}, day, el('span', {}, day.value)))),
    ],
    read: () => ({ kind: 'supply', title: title.value.trim(), when: days.filter((day) => day.checked).map((day) => day.value).join(',') || EVERY_DAY }),
  };
}

function stepForm(item) {
  const title = text(item?.title, { required: true, maxLength: 8 });
  const when = select(item?.when ?? SLOTS[0], SLOTS.map((slot) => [slot, slot]));
  const picture = select(item?.icon ?? STEP_ICONS[0][0], STEP_ICONS);
  const minutes = select(item?.minutes ?? '', [['', '없음'], ['2', '2분'], ['5', '5분'], ['10', '10분']]);
  return {
    nodes: [
      field('할 일 (8자까지)', title),
      el('div', { class: 'pair even' }, field('묶음', when), field('그림', picture)),
      field('시간 재기', minutes),
    ],
    // 새로 넣거나 묶음을 옮기면 맨 뒤로 간다.
    read: () => ({ kind: 'step', title: title.value.trim(), when: when.value, icon: picture.value, minutes: minutes.value, ...(item?.when !== when.value && { sort: '99' }) }),
  };
}

function wordForm(item) {
  const title = text(item?.title, { required: true, maxLength: 20 });
  const when = select(item?.when ?? '일정', [['일정', '아이들 일정에만'], ['나들이', '나들이 스티커에도']]);
  return {
    nodes: [field('일정 제목에 들어가는 말', title), field('보일 곳', when)],
    read: () => ({ kind: 'word', title: title.value.trim(), when: when.value }),
  };
}

export const FORMS = { shopping: shoppingForm, fridge: fridgeForm, memo: memoForm, events: eventForm, supply: supplyForm, step: stepForm, word: wordForm };
