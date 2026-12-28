import { chooseAdapter, createApi } from '../shared/api.js';
import { openConnectionDialog } from '../shared/connection.js';
import { createAi } from '../shared/ai.js';
import { readKey } from '../shared/gemini.js';
import { openMove } from '../shared/move.js';
import { enableOffline } from '../shared/offline.js';
import { buildForm, listNodes, openEditor, tableOf } from '../shared/editor.js';
import { FORMS } from '../shared/forms.js';
import { createClock, el, newId, toYmd } from '../shared/util.js';
import { renderDinner } from '../shared/dinner-view.js';
import { openKeyDialog } from '../shared/key.js';
import { kidRows } from '../shared/kids.js';
import { openImport } from './import.js';
import { kidsNodes } from './kids-tab.js';
import { AMOUNT, STOCK, USED, openPhotoReview } from './photo.js';

const TABS = [['shopping', '장보기'], ['fridge', '냉장고'], ['memo', '메모'], ['events', '일정'], ['dinner', '저녁'], ['kids', '아이들']];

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
  toastTimer = setTimeout(hideToast, 6000);
}

const hideToast = () => { $('toast').hidden = true; };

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

// 제미나이가 필요한 일은 키부터 확인한다. 데모는 키 없이 예시로 동작한다.
const needKey = (run) => (ai.demo || readKey() ? run() : openKeyDialog(() => toast('키를 저장했습니다. 버튼을 다시 눌러 주세요.')));

const loadFridge = async () => (await api.snapshot()).lists.fridge;
const afterSaving = async (count) => { if (count) toast(`${count}개를 반영했습니다.`); await refresh(); };

function photoButton(label, mode, name) {
  const picker = el('input', {
    type: 'file', accept: 'image/*', multiple: true, hidden: true,
    onchange() {
      const files = [...picker.files];
      picker.value = '';
      if (files.length) openPhotoReview({ mode, files, loadFridge, today: today(), ai, api, onSaved: afterSaving });
    },
  });
  return el('div', { class: name }, picker, el('button', { type: 'button', class: 'wide', onclick: () => needKey(() => picker.click()) }, label));
}

const fridgeTools = () => el('div', { class: 'tools' },
  photoButton('사진으로 냉장고 정리', STOCK, 'photo-entry'),
  photoButton('사진으로 재료 양 비교', AMOUNT, 'amount-entry'),
  photoButton('사진으로 쓴 재료 빼기', USED, 'used-entry'),
  el('button', { type: 'button', class: 'wide', id: 'import', onclick: () => openImport({ loadFridge, today: today(), api, onSaved: afterSaving }) }, '엑셀·CSV로 한 번에 넣기'));

function renderDinnerTab() {
  const { top, list } = renderDinner({ data, today: today(), mode: adapter.mode, ai, api, act, toast, needKey, redraw: () => { if (tab === 'dinner') renderDinnerTab(); } });
  $('form').replaceChildren(top);
  $('list').replaceChildren(...list);
}

function renderAddForm(focus = false) {
  if (tab === 'dinner') return; // 저녁 탭은 renderList에서 한꺼번에 그린다.
  const id = newId();
  // 아이들 탭에서 바로 넣는 것은 준비물이다. 표가 없는 예전 서버에서는 칸을 두지 않는다.
  const list = tab === 'kids' ? 'supply' : tab;
  if (tab === 'kids' && !(data && kidRows(data, 'supply'))) { $('form').replaceChildren(); return; }
  const from = tab;
  const saved = async () => {
    // 저장하는 사이에 다른 탭으로 옮겼다면 그 탭의 입력을 건드리지 않는다.
    if (tab === from) renderAddForm(true);
    toast('저장했습니다.');
    await refresh();
  };
  const isEvent = list === 'events';
  const node = buildForm(FORMS[list](null, today()), isEvent ? '일정 추가' : list === 'supply' ? '준비물 추가' : '추가', async (values) => {
    await (isEvent ? api.addEvent({ id, ...values }) : api.add(tableOf(list), { id, ...values }));
    await saved();
  }, { onError: hideToast });
  $('form').replaceChildren(...(list === 'fridge' ? [fridgeTools()] : []), node);
  if (focus) node.querySelector('input, textarea').focus();
}

const openItem = (list, item) => openEditor({
  list, item, today: today(), api,
  onSaved: (text) => { toast(text); refresh(); },
  onRemove: () => remove(tableOf(list), item.id),
  onError: hideToast,
});

function renderList() {
  $('trash').hidden = true;
  if (tab === 'dinner') { renderDinnerTab(); return; }
  if (!data) return;
  if (tab === 'kids') {
    if (!$('form').firstChild) renderAddForm();
    $('list').replaceChildren(...kidsNodes({ data, today: today(), api, act, open: openItem }));
    renderTrash('kids');
    return;
  }
  const list = tab;
  const items = list === 'events' ? data.events : data.lists[list];
  if (!items) {
    $('list').replaceChildren(el('p', { class: 'hot' }, '일정을 불러오지 못했습니다.'));
    return;
  }
  $('list').replaceChildren(...listNodes(list, items, {
    today: today(),
    onOpen: (item) => openItem(list, item),
    onCheck: (item, done) => act(() => api.update(list, item.id, { done })),
  }));
  if (list === 'events') {
    $('list').append(el('p', { class: 'sub' }, items.length ? '일정을 누르면 고칠 수 있습니다. 지우려면 구글 캘린더 앱을 쓰세요.' : '다가오는 7일 동안 일정이 없습니다.'));
    return;
  }
  const done = list === 'shopping' ? data.lists.shopping.filter((item) => item.done) : [];
  if (done.length) {
    $('list').prepend(el('button', {
      type: 'button', class: 'wide', id: 'move', 'aria-haspopup': 'dialog',
      onclick: () => openMove({ items: done, today: today(), api, onSaved: (text) => { toast(text); refresh(); } }),
    }, `체크한 ${done.length}개 이동`));
  }
  if (!items.length) $('list').append(el('p', { class: 'sub' }, '아직 없습니다. 위에서 추가하세요.'));
  renderTrash(list);
}

function renderTrash(list) {
  const trash = data.trash[list] ?? [];
  $('trash').hidden = !trash.length;
  $('trash').querySelector('ul').replaceChildren(...trash.map((item) => el('li', { class: 'item' },
    el('span', { class: 'label' }, item.name ?? item.text ?? item.title),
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
// 시험용 주소(?demo, ?now)는 보드로 갈 때도 이어진다.
const params = new URLSearchParams(location.search);
$('go-board').search = params;
params.set('edit', '1');
$('go-edit').search = params;
$('connect').onclick = openConnectionDialog;
$('key').onclick = () => openKeyDialog(() => toast('제미나이 키를 저장했습니다.'));
selectTab(tab);
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('load', enableOffline);
