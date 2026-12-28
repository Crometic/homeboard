import { TITLES, checkPatch, itemsOf, listNodes, openEditor, showDialog, tableOf } from '../shared/editor.js';
import { createAi } from '../shared/ai.js';
import { renderDinner } from '../shared/dinner-view.js';
import { readKey } from '../shared/gemini.js';
import { openKeyDialog } from '../shared/key.js';
import { el } from '../shared/util.js';

const IDLE_MS = 5 * 60_000;

export const editItem = (options) => openEditor({ ...options, idle: IDLE_MS });

// 위젯을 누르면 여는 전체 목록. 위젯에서 '외 N개'로 접힌 것까지 모두 보이고, 줄을 누르면 고친다.
// host: { getData, today(), api, reload(), onClose }. 돌려주는 draw()를 부르면 새 내용으로 다시 그린다.
export function openList(list, { getData, today, api, reload, onClose }) {
  const body = el('div', { class: 'scroll' });
  const message = el('p', { class: 'error', role: 'alert', hidden: true });
  const edit = (item) => editItem({ list, item, today: today(), api, onSaved: reload });
  const check = async (item, done) => {
    message.hidden = true;
    try {
      await api.update(tableOf(list), item.id, checkPatch(list, done, today()));
    } catch (error) {
      message.textContent = `저장하지 못했습니다. ${error.message}`;
      message.hidden = false;
      draw();
      return;
    }
    await reload();
  };

  function draw() {
    const data = getData();
    const items = itemsOf(data, list);
    const { scrollTop } = body;
    if (!items) body.replaceChildren(el('p', { class: 'sub' }, '내용을 불러오지 못했습니다.'));
    else if (!items.length) body.replaceChildren(el('p', { class: 'sub' }, list === 'events' ? '다가오는 7일 동안 일정이 없습니다.' : '아직 없습니다.'));
    else body.replaceChildren(...listNodes(list, items, { today: today(), onOpen: edit, onCheck: check }));
    body.scrollTop = scrollTop;
    count.textContent = items?.length ? ` ${items.length}개` : '';
  }

  const count = el('span', { class: 'sub' });
  draw();
  openSheet({ title: TITLES[list], count, message, body, onClose, extra: el('button', { type: 'button', onclick: () => edit(null) }, '추가') });
  return { draw };
}

// 오늘 저녁 고르기. 내용과 동작은 폰의 저녁 탭(dinner-view.js)과 같다.
export function openDinner(_, { getData, today, api, reload, onClose }) {
  const ai = createAi(api.mode === 'demo');
  const body = el('div', { class: 'scroll' });
  const message = el('p', { class: 'suggestion', role: 'status', hidden: true });
  const toast = (text) => { message.textContent = text; message.hidden = false; };
  let asking = false;
  let saving = false;

  const act = async (task, done) => {
    if (saving) return;
    saving = true;
    try {
      await task();
      done();
    } catch (error) {
      toast(`저장하지 못했습니다. ${error.message} 다시 눌러 주세요.`);
    }
    await reload();
    saving = false;
  };
  const needKey = async (run) => {
    if (!ai.demo && !readKey()) {
      openKeyDialog(() => toast('키를 저장했습니다. 버튼을 다시 눌러 주세요.'));
      return;
    }
    message.hidden = true;
    asking = true;
    await run();
    asking = false;
    redraw();
  };

  function redraw() {
    const { scrollTop } = body;
    const { top, list } = renderDinner({ data: getData(), today: today(), mode: api.mode, ai, api, act, toast, needKey, redraw: showNew });
    body.replaceChildren(top, ...list);
    body.scrollTop = scrollTop;
  }
  // 다른 추천 목록으로 바뀌면 처음부터 보여 준다.
  const showNew = () => { redraw(); body.scrollTop = 0; };
  redraw();
  openSheet({ title: '오늘 저녁', message, body, onClose });
  // 추천을 기다리는 동안에는 1분 갱신이 '고르고 있습니다' 단추를 되살리지 않게 한다.
  return { draw: () => { if (!asking) redraw(); } };
}

function openSheet({ title, count, message, body, extra, onClose }) {
  const dialog = showDialog({
    label: count ? `${title} 전체 목록` : title,
    name: 'listing',
    idle: IDLE_MS,
    onClose,
    content: el('form', { onsubmit: (event) => event.preventDefault() },
      el('h2', {}, title, count),
      message,
      body,
      el('div', { class: 'buttons' }, extra, el('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => dialog.close() }, '닫기'))),
  });
  // 바깥을 눌러도 닫힌다.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}
