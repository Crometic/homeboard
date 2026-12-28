import { FORMS } from './forms.js';
import { isForDay, isPacked, kidRows, packPatch, sortSupplies } from './kids.js';
import { expiryStatus, sortByExpiry } from './shelf-life.js';
import { el, newId, shortDate } from './util.js';

// 폰 편집 앱과 보드가 함께 쓰는 목록 모양과 고치기 창
export const TITLES = { shopping: '장보기', fridge: '냉장고', memo: '메모', events: '일정', supply: '준비물', step: '순서', word: '일정 고르는 말' };
// 아이들 화면의 세 목록은 kids 탭 하나에 kind로 나뉘어 들어 있다.
const KID_LISTS = ['supply', 'step', 'word'];
export const tableOf = (list) => (KID_LISTS.includes(list) ? 'kids' : list);
export const itemsOf = (data, list) => (KID_LISTS.includes(list) ? kidRows(data, list) : list === 'events' ? data?.events : data?.lists[list]);
const CHECKED = { shopping: '샀음', supply: '챙김' };
export const checkPatch = (list, done, today) => (list === 'supply' ? packPatch(done, today) : { done });
const FRIDGE_GROUPS = { past: '기한 지남 (저녁 추천에 쓰지 않음)', soon: '먼저 쓸 것 (3일 안)', ok: '여유 있는 것', none: '날짜 없는 것' };
const CALENDAR = 'https://calendar.google.com/';

const ROWS = {
  shopping: (items) => [...items]
    .sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ item, label: item.name, note: item.qty, done: item.done })),
  supply: (items, today) => sortSupplies(items, today)
    .map((item) => ({ item, label: item.title, note: item.when, done: isPacked(item, today), group: isForDay(item, today) ? '오늘' : '다른 요일' }))
    .sort((a, b) => Number(a.group !== '오늘') - Number(b.group !== '오늘')),
  word: (items) => items.map((item) => ({ item, label: item.title, note: item.when })),
  fridge: (items, today) => sortByExpiry(items, today).map((item) => {
    const status = expiryStatus(item, today);
    return { item, label: item.qty ? `${item.name} ${item.qty}` : item.name, note: status.label, level: status.level, group: FRIDGE_GROUPS[status.level] };
  }),
  memo: (items) => [...items]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ item, label: item.text, note: item.author })),
  events: (items) => items.map((item) => ({ item, label: item.title, note: `${shortDate(item.start)} ${item.allDay ? '종일' : item.start.slice(11)}` })),
};

// 목록 전체를 묶음 제목과 줄로 만든다. 줄을 누르면 onOpen, 장보기와 준비물의 네모를 누르면 onCheck.
export function listNodes(list, items, { today, onOpen, onCheck }) {
  const rows = ROWS[list](items, today);
  const node = ({ item, label, note, level, done }) => el('li', { class: done ? 'item done' : 'item' },
    CHECKED[list] ? el('input', {
      type: 'checkbox',
      checked: Boolean(done),
      'aria-label': `${label} ${CHECKED[list]}`,
      onchange: (event) => onCheck(item, event.target.checked),
    }) : null,
    el('button', { class: 'open', type: 'button', 'aria-haspopup': 'dialog', onclick: () => onOpen(item) },
      el('span', { class: 'label' }, label),
      note ? el('span', { class: { soon: 'right hot', past: 'right expired' }[level] ?? 'right sub' }, note) : null));
  return [...new Set(rows.map((row) => row.group))].flatMap((group) => [
    group ? el('h3', {}, group) : '',
    el('ul', {}, rows.filter((row) => row.group === group).map(node)),
  ]);
}

// 저장이 실패하면 입력을 그대로 두고 다시 시도하게 한다. 같은 id로 다시 보내므로 두 번 저장되지 않는다.
export function buildForm(form, label, save, { extra = [], onError } = {}) {
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const submit = el('button', { class: 'primary', type: 'submit' }, label);
  return el('form', {
    async onsubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      try {
        await save(form.read());
      } catch (problem) {
        error.textContent = `저장하지 못했습니다. ${problem.message} 입력한 내용은 그대로 있습니다.`;
        error.hidden = false;
        onError?.();
        submit.textContent = '다시 시도';
      }
      submit.disabled = false;
    },
  }, form.nodes, error, el('div', { class: 'buttons' }, extra, submit));
}

// idle: 이 시간 동안 만지지 않으면 닫는다. 늘 켜 두는 보드에서 열어 둔 채 잊어도 돌아오게 한다.
export function showDialog({ label, name, content, idle, onClose }) {
  let timer;
  const wait = () => { clearTimeout(timer); if (idle) timer = setTimeout(() => dialog.close(), idle); };
  const dialog = el('dialog', {
    class: `connection fields ${name}`,
    'aria-label': label,
    oninput: wait,
    onpointerdown: wait,
    onclose: (event) => { if (event.target !== dialog) return; clearTimeout(timer); dialog.remove(); onClose?.(); },
  }, content);
  wait();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// 고치기(item 있음)와 추가(item 없음) 창. onSaved(글)은 바뀐 뒤에 불린다.
// onRemove가 없으면 지운 뒤 이 창에서 바로 되돌릴 수 있게 한다.
export function openEditor({ list, item, today, api, idle, onSaved, onRemove, onError }) {
  const title = `${TITLES[list]} ${item ? '고치기' : '추가'}`;
  const close = () => dialog.close();
  const button = (label, onclick, name = '') => el('button', { type: 'button', class: name, onclick }, label);
  const heading = (text) => el('h2', {}, text);
  const id = item?.id ?? newId();
  const table = tableOf(list);

  const removed = () => {
    const error = el('p', { class: 'error', role: 'alert' });
    const undo = button('되돌리기', async () => {
      undo.disabled = true;
      try {
        await api.restore(table, id);
        close();
        onSaved('되살렸습니다.');
      } catch (problem) {
        error.textContent = `되돌리지 못했습니다. ${problem.message}`;
        undo.disabled = false;
      }
    });
    dialog.replaceChildren(el('form', {}, heading('지웠습니다'), el('p', { class: 'sub' }, '7일 안에는 폰의 최근 지운 항목에서도 되살릴 수 있습니다.'), error,
      el('div', { class: 'buttons' }, undo, button('닫기', close, 'primary'))));
  };
  const remove = async (event) => {
    if (onRemove) { close(); onRemove(item); return; }
    const { target } = event;
    const error = target.form.querySelector('.error');
    target.disabled = true;
    try {
      await api.remove(table, id);
      removed();
      onSaved('지웠습니다.');
    } catch (problem) {
      error.textContent = `지우지 못했습니다. ${problem.message}`;
      error.hidden = false;
      target.disabled = false;
    }
  };

  const save = async (values) => {
    if (list === 'events') await (item ? api.updateEvent(item, values) : api.addEvent({ id, ...values }));
    else await (item ? api.update(table, id, values) : api.add(table, { id, ...values }));
    close();
    onSaved('저장했습니다.');
  };

  const extra = [item && list !== 'events' ? button('삭제', remove) : null, button('취소', close)];
  // repeats를 보내지 않는 예전 서버는 일정 고치기를 모른다.
  const oldServer = list === 'events' && item && item.repeats === undefined;
  const form = oldServer
    ? el('form', {}, el('p', {}, item.title), el('p', { class: 'sub' }, '아직 여기서 고칠 수 없습니다. 서버를 새 버전으로 배포하면 됩니다. 그 전에는 구글 캘린더에서 고쳐 주세요.'),
      el('div', { class: 'buttons' }, button('닫기', close), el('a', { class: 'primary', href: CALENDAR, target: '_blank', rel: 'noopener noreferrer' }, '구글 캘린더 열기')))
    : buildForm(FORMS[list](item, today), item ? '저장' : '추가', save, { extra, onError });
  form.prepend(heading(title));
  const dialog = showDialog({ label: title, name: 'editor', content: form, idle });
}
