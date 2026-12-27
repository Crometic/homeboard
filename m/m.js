import { chooseAdapter, createApi } from '../shared/api.js';
import { openConnectionDialog } from '../shared/connection.js';
import { createAi } from '../shared/ai.js';
import { readKey } from '../shared/gemini.js';
import { enableOffline } from '../shared/offline.js';
import { expiryStatus, sortByExpiry } from '../shared/shelf-life.js';
import { createClock, el, newId, shortDate, toYmd } from '../shared/util.js';
import { renderDinner } from './dinner.js';
import { ITEM_FORMS, eventForm } from './forms.js';
import { openKeyDialog } from './key.js';
import { openPhotoReview } from './photo.js';

const TABS = [['shopping', '장보기'], ['fridge', '냉장고'], ['memo', '메모'], ['events', '일정'], ['dinner', '저녁']];

const clock = createClock();
const adapter = chooseAdapter(clock);
const api = createApi(adapter);
const ai = createAi(adapter.mode === 'demo');
const $ = (id) => document.getElementById(id);
const today = () => toYmd(clock());

let tab = 'shopping';
let data = null;
let toastTimer;

function toast(message, action) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(el('span', {}, message), action ? el('button', { type: 'button', onclick: action.run }, action.label) : '');
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

async function refresh() {
  try {
    data = await api.snapshot({ trash: true });
    $('load-error').hidden = true;
  } catch (error) {
    $('load-error').textContent = `최신 내용을 불러오지 못했습니다. ${error.message}`;
    $('load-error').hidden = false;
  }
  renderList();
}

// 목록에서 바로 누르는 동작(체크, 삭제, 되살리기)
async function act(task, done) {
  try {
    await task();
    done?.();
  } catch (error) {
    toast(`저장하지 못했습니다. ${error.message}`, { label: '다시 시도', run: () => act(task, done) });
  }
  await refresh();
}

const restore = (list, id) => act(() => api.restore(list, id), () => toast('되살렸습니다.'));
const remove = (list, id) => act(() => api.remove(list, id), () => toast('지웠습니다.', { label: '되돌리기', run: () => restore(list, id) }));

// 저장이 실패하면 입력을 그대로 두고 다시 시도하게 한다. 같은 id로 다시 보내므로 두 번 저장되지 않는다.
function buildForm(form, label, save, extra = []) {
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
        $('toast').hidden = true;
        submit.textContent = '다시 시도';
      }
      submit.disabled = false;
    },
  }, form.nodes, error, el('div', { class: 'buttons' }, extra, submit));
}

// 제미나이가 필요한 일은 키부터 확인한다. 데모는 키 없이 예시로 동작한다.
const needKey = (run) => (ai.demo || readKey() ? run() : openKeyDialog(() => toast('키를 저장했습니다. 버튼을 다시 눌러 주세요.')));

function photoButton() {
  const picker = el('input', {
    type: 'file', accept: 'image/*', multiple: true, hidden: true,
    async onchange() {
      const files = [...picker.files];
      picker.value = '';
      if (!files.length) return;
      await refresh();
      if (!data) return;
      openPhotoReview({
        files, fridge: data.lists.fridge, today: today(), ai, api,
        onSaved: async (count) => { if (count) toast(`${count}개를 반영했습니다.`); await refresh(); },
      });
    },
  });
  return el('div', { class: 'photo-entry' }, picker, el('button', { type: 'button', class: 'wide', onclick: () => needKey(() => picker.click()) }, '사진으로 냉장고 정리'));
}

function renderDinnerTab() {
  const { top, list } = renderDinner({ data, today: today(), ai, api, act, toast, needKey, redraw: () => { if (tab === 'dinner') renderDinnerTab(); } });
  $('form').replaceChildren(top);
  $('list').replaceChildren(...list);
}

function renderAddForm(focus = false) {
  if (tab === 'dinner') return; // 저녁 탭은 renderList에서 한꺼번에 그린다.
  const id = newId();
  const list = tab;
  const saved = async () => {
    // 저장하는 사이에 다른 탭으로 옮겼다면 그 탭의 입력을 건드리지 않는다.
    if (tab === list) renderAddForm(true);
    toast('저장했습니다.');
    await refresh();
  };
  const node = list === 'events'
    ? buildForm(eventForm(today()), '일정 추가', async (event) => { await api.addEvent({ id, ...event }); await saved(); })
    : buildForm(ITEM_FORMS[list](null, today()), '추가', async (item) => { await api.add(list, { id, ...item }); await saved(); });
  $('form').replaceChildren(...(list === 'fridge' ? [photoButton()] : []), node);
  if (focus) node.querySelector('input, textarea').focus();
}

function openEditor(list, item) {
  const dialog = $('editor');
  const close = () => dialog.close();
  dialog.replaceChildren(buildForm(ITEM_FORMS[list](item, today()), '저장', async (patch) => {
    await api.update(list, item.id, patch);
    close();
    toast('저장했습니다.');
    await refresh();
  }, [
    el('button', { type: 'button', onclick: () => { close(); remove(list, item.id); } }, '삭제'),
    el('button', { type: 'button', onclick: close }, '취소'),
  ]));
  dialog.showModal();
}

const ROWS = {
  shopping: (items) => [...items]
    .sort((a, b) => Number(a.done) - Number(b.done) || b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ item, label: item.name, note: item.qty })),
  fridge: (items) => sortByExpiry(items, today()).map((item) => {
    const status = expiryStatus(item, today());
    return { item, label: item.qty ? `${item.name} ${item.qty}` : item.name, note: status.label, hot: ['past', 'soon'].includes(status.level) };
  }),
  memo: (items) => [...items]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ item, label: item.text, note: item.author })),
};

function itemRow(list, { item, label, note, hot }) {
  return el('li', { class: item.done ? 'item done' : 'item' },
    list === 'shopping' ? el('input', {
      type: 'checkbox',
      checked: Boolean(item.done),
      'aria-label': `${label} 샀음`,
      onchange: (event) => act(() => api.update(list, item.id, { done: event.target.checked })),
    }) : null,
    el('button', { class: 'open', type: 'button', onclick: () => openEditor(list, item) },
      el('span', { class: 'label' }, label),
      note ? el('span', { class: hot ? 'right hot' : 'right sub' }, note) : null));
}

function renderEvents() {
  if (!data.events) {
    $('list').replaceChildren(el('p', { class: 'hot' }, '일정을 불러오지 못했습니다.'));
    return;
  }
  const rows = data.events.map((e) => el('li', { class: 'item' }, el('div', { class: 'open' },
    el('span', { class: 'label' }, e.title),
    el('span', { class: 'right sub' }, `${shortDate(e.start)} ${e.allDay ? '종일' : e.start.slice(11)}`))));
  $('list').replaceChildren(
    rows.length ? el('ul', {}, rows) : el('p', { class: 'sub' }, '다가오는 7일 동안 일정이 없습니다.'),
    el('p', { class: 'sub' }, '일정을 고치거나 지우려면 구글 캘린더 앱을 쓰세요.'));
}

function renderList() {
  $('trash').hidden = true;
  if (tab === 'dinner') { renderDinnerTab(); return; }
  if (!data) return;
  if (tab === 'events') { renderEvents(); return; }
  const list = tab;
  const rows = ROWS[list](data.lists[list]).map((row) => itemRow(list, row));
  $('list').replaceChildren(rows.length ? el('ul', {}, rows) : el('p', { class: 'sub' }, '아직 없습니다. 위에서 추가하세요.'));
  const trash = data.trash[list];
  $('trash').hidden = !trash.length;
  $('trash').querySelector('ul').replaceChildren(...trash.map((item) => el('li', { class: 'item' },
    el('span', { class: 'label' }, item.name ?? item.text),
    el('button', { type: 'button', onclick: () => restore(list, item.id) }, '되살리기'))));
}

function selectTab(id) {
  tab = id;
  $('tabs').replaceChildren(...TABS.map(([key, label]) => el('button', {
    type: 'button', 'aria-pressed': String(key === id), onclick: () => selectTab(key),
  }, label)));
  renderAddForm();
  renderList();
}

if (adapter.mode === 'demo') {
  $('demo').hidden = false;
  $('offline').checked = adapter.offline;
  $('offline').onchange = (event) => { adapter.offline = event.target.checked; refresh(); };
  $('reset').onclick = () => { adapter.reset(); refresh(); };
}
$('connect').onclick = openConnectionDialog;
$('key').onclick = () => openKeyDialog(() => toast('제미나이 키를 저장했습니다.'));
selectTab(tab);
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('load', enableOffline);
