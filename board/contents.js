import { TITLES, listNodes, openEditor, showDialog } from '../shared/editor.js';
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
      await api.update(list, item.id, { done });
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
    const items = list === 'events' ? data?.events : data?.lists[list];
    const { scrollTop } = body;
    if (!items) body.replaceChildren(el('p', { class: 'sub' }, '내용을 불러오지 못했습니다.'));
    else if (!items.length) body.replaceChildren(el('p', { class: 'sub' }, list === 'events' ? '다가오는 7일 동안 일정이 없습니다.' : '아직 없습니다.'));
    else body.replaceChildren(...listNodes(list, items, { today: today(), onOpen: edit, onCheck: check }));
    body.scrollTop = scrollTop;
    count.textContent = items?.length ? ` ${items.length}개` : '';
  }

  const count = el('span', { class: 'sub' });
  draw();
  const dialog = showDialog({
    label: `${TITLES[list]} 전체 목록`,
    name: 'listing',
    idle: IDLE_MS,
    onClose,
    content: el('form', { onsubmit: (event) => event.preventDefault() },
      el('h2', {}, TITLES[list], count),
      message,
      body,
      el('div', { class: 'buttons' },
        el('button', { type: 'button', onclick: () => edit(null) }, '추가'),
        el('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => dialog.close() }, '닫기'))),
  });
  // 바깥을 눌러도 닫힌다.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  return { draw };
}
